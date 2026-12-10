import gzip
import json
from datetime import UTC, datetime, timedelta

import httpx2
import polars as pl
import pytest

from fantasy import _runs, store
from fantasy.stages import endzone_backfill as ez
from fantasy.stages import snapshot_odds as so

KEY = "SECRET-ENDZONE-KEY"
NOW = datetime(2026, 12, 10, 18, tzinfo=UTC)
SCHEDULE = pl.DataFrame(
    {
        "game_id": ["2025_02_KC_PHI", "2025_01_DAL_PHI", "2025_01_KC_LAC", "2025_19_LAR_PHI"],
        "season": [2025, 2025, 2025, 2025],
        "week": [2, 1, 1, 19],
        "game_type": ["REG", "REG", "REG", "WC"],
    }
)


class FakeApi:
    """EndzoneAPI with a balance: each call charges its price and reports what is left."""

    def __init__(self, balance: int, status: int = 200) -> None:
        self.balance, self.status = balance, status
        self.calls: list[tuple[str, dict, dict]] = []

    def __call__(self, url, json=None, headers=None, timeout=None):
        tool = url.rsplit("/", 1)[1]
        self.calls.append((tool, json, headers))
        if self.status != 200:
            return httpx2.Response(self.status)
        cost = 1 if tool == "list_teams" else ez.GAME_COST
        if self.balance < cost:
            return httpx2.Response(402)
        self.balance -= cost
        body = {"data": {"games": 1, "props": [{"game_id": (json or {}).get("game_id")}]}}
        head = {"x-credits-used": str(cost), "x-credits-remaining": str(self.balance)}
        return httpx2.Response(200, json=body, headers=head)

    def bought(self) -> list[str]:
        return [body["game_id"] for tool, body, _ in self.calls if tool == "get_player_props"]


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setenv(ez.KEY_NAME, KEY)
    monkeypatch.setattr(store, "read_table", lambda *a, **k: SCHEDULE)
    monkeypatch.setattr(ez, "PAUSE_SECONDS", 0)
    _runs._soft_failures.clear()

    def make(balance: int, status: int = 200) -> FakeApi:
        fake = FakeApi(balance, status)
        monkeypatch.setattr(httpx2, "post", fake)
        return fake

    yield make
    _runs._soft_failures.clear()


def test_pending_games_are_this_regular_season_by_week_without_bought_ones():
    assert ez.pending_games(SCHEDULE, {"2025_01_KC_LAC"}) == ["2025_01_DAL_PHI", "2025_02_KC_PHI"]


def test_buys_by_week_above_the_floor_and_saves_body_and_ledger(tmp_path, api):
    fake = api(1 + 2 * ez.GAME_COST + ez.CREDIT_FLOOR)  # the balance read, then two games
    assert ez.run(out_dir=tmp_path, now=NOW) == 2
    assert fake.bought() == ["2025_01_DAL_PHI", "2025_01_KC_LAC"]
    assert all(headers == {"x-api-key": KEY} for _, _, headers in fake.calls)
    saved = json.loads(
        gzip.decompress((tmp_path / "2025" / "2025_01_DAL_PHI.json.gz").read_bytes())
    )
    assert saved["data"]["props"] == [{"game_id": "2025_01_DAL_PHI"}]
    ledger = ez.read_ledger(tmp_path)
    assert [r["call"] for r in ledger] == ["list_teams", "get_player_props", "get_player_props"]
    assert ledger[-1]["credits_remaining"] == str(ez.CREDIT_FLOOR)


def test_the_ledger_prevents_buying_a_game_twice(tmp_path, api):
    api(1 + ez.GAME_COST + ez.CREDIT_FLOOR)
    ez.run(out_dir=tmp_path, now=NOW)
    (tmp_path / "2025" / "2025_01_DAL_PHI.json.gz").unlink()  # the ledger alone still counts it
    fake = api(500)
    later = datetime.now(UTC) + ez.BALANCE_TTL + timedelta(hours=1)
    assert ez.run(out_dir=tmp_path, now=later) == 2
    assert fake.bought() == ["2025_01_KC_LAC", "2025_02_KC_PHI"]


def test_a_fresh_low_balance_makes_no_call(tmp_path, api):
    api(1 + ez.GAME_COST + ez.CREDIT_FLOOR)
    ez.run(out_dir=tmp_path, now=NOW)
    fake = api(500)
    assert ez.run(out_dir=tmp_path, now=datetime.now(UTC)) == 0
    assert fake.calls == []


def test_an_empty_balance_stops_without_a_failure(tmp_path, api):
    fake = api(0)
    assert ez.run(out_dir=tmp_path, now=NOW) == 0
    assert [tool for tool, _, _ in fake.calls] == ["list_teams"]
    assert _runs._soft_failures == []


@pytest.mark.parametrize("status", [429, 500])
def test_other_errors_fail_soft_and_never_show_the_key(tmp_path, api, capsys, status):
    api(500, status)
    assert ez.run(out_dir=tmp_path, now=NOW) == 0
    printed = capsys.readouterr().out
    assert str(status) in printed and KEY not in printed
    assert len(_runs._soft_failures) == 1 and KEY not in _runs._soft_failures[0]


def test_a_network_error_quoting_the_key_is_redacted(tmp_path, api, monkeypatch, capsys):
    api(500)

    def fail(*args, **kwargs):
        raise httpx2.ConnectError(f"cannot reach {ez.BASE}?key={KEY}")

    monkeypatch.setattr(httpx2, "post", fail)
    ez.run(out_dir=tmp_path, now=NOW)
    printed = capsys.readouterr().out
    assert "ConnectError" in printed and KEY not in printed and "[key]" in printed
    assert KEY not in _runs._soft_failures[0]


def test_a_paid_reply_without_props_is_kept_and_fails_soft(tmp_path, api, monkeypatch):
    head = {"x-credits-used": "20", "x-credits-remaining": "400"}
    monkeypatch.setattr(
        httpx2, "post", lambda *a, **k: httpx2.Response(200, text="oops", headers=head)
    )
    assert ez.run(out_dir=tmp_path, now=NOW) == 1  # counted bought: never paid for again
    assert gzip.decompress((tmp_path / "2025" / "2025_01_DAL_PHI.json.gz").read_bytes()) == b"oops"
    assert len(_runs._soft_failures) == 1


def test_without_a_key_it_makes_no_call(tmp_path, api, monkeypatch):
    fake = api(500)
    monkeypatch.delenv(ez.KEY_NAME)
    monkeypatch.setattr(ez, "api_key", lambda name: so.api_key(tmp_path / ".env", name))
    assert ez.run(out_dir=tmp_path / "out", now=NOW) == 0
    assert fake.calls == [] and not (tmp_path / "out").exists()


def test_redact_blanks_every_copy_of_the_key():
    assert so.redact(f"a {KEY} b {KEY}", KEY) == "a [key] b [key]"


def test_a_plain_json_file_from_the_first_run_counts_as_bought(tmp_path):
    (tmp_path / "2025").mkdir()
    (tmp_path / "2025" / "2025_01_ARI_NO.json").write_text("{}")
    (tmp_path / "2025" / "2025_01_DAL_PHI.json.gz").write_bytes(gzip.compress(b"{}"))
    assert ez.bought(tmp_path, []) == {"2025_01_ARI_NO", "2025_01_DAL_PHI"}
