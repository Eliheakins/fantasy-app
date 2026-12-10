import gzip
import json
from datetime import UTC, datetime
from pathlib import Path

import httpx2
import pytest

from fantasy import _runs
from fantasy.stages import prop_points
from fantasy.stages import propline_snapshot as ps
from fantasy.stages import snapshot_odds as so

KEY = "SECRET-PROPLINE-KEY"
NOW = datetime(2026, 12, 10, 18, tzinfo=UTC)
SRC = Path(__file__).resolve().parents[3] / "src"


def _event(event_id: str) -> dict:
    over = {"name": "Over", "description": "Kirk Cousins", "price": -111, "point": 237.5}
    under = {"name": "Under", "description": "Kirk Cousins", "price": -113, "point": 237.5}
    return {
        "id": event_id,
        "commence_time": "2026-12-13T18:00:00Z",
        "home_team": "New England Patriots",
        "away_team": "Minnesota Vikings",
        "bookmakers": [
            {
                "key": "draftkings",
                "markets": [{"key": "player_pass_yds", "outcomes": [over, under]}],
            }
        ],
    }


@pytest.fixture
def with_key(monkeypatch):
    monkeypatch.setenv(ps.KEY_NAME, KEY)
    _runs._soft_failures.clear()
    yield
    _runs._soft_failures.clear()


def _reply(monkeypatch, response: httpx2.Response | Exception) -> list[dict]:
    calls: list[dict] = []

    def fake_get(url, **kwargs):
        calls.append({"url": url, **kwargs})
        if isinstance(response, Exception):
            raise response
        return response

    monkeypatch.setattr(httpx2, "get", fake_get)
    return calls


def test_one_call_saves_each_game_gzipped_in_a_stamped_folder(tmp_path, monkeypatch, with_key):
    calls = _reply(monkeypatch, httpx2.Response(200, json=[_event("918901"), _event("53192")]))
    assert ps.run(tmp_path, NOW) == 2
    folder = tmp_path / "20261210T180000Z"
    assert sorted(p.name for p in folder.iterdir()) == ["53192.json.gz", "918901.json.gz"]
    assert json.loads(gzip.decompress((folder / "918901.json.gz").read_bytes())) == _event("918901")
    assert len(calls) == 1
    assert calls[0]["headers"] == {"X-API-Key": KEY}  # a header, never a query parameter
    assert KEY not in json.dumps(calls[0]["params"]) and KEY not in calls[0]["url"]


def test_without_a_key_it_makes_no_call(tmp_path, monkeypatch):
    monkeypatch.delenv(ps.KEY_NAME, raising=False)
    monkeypatch.setattr(ps, "api_key", lambda name: so.api_key(tmp_path / ".env", name))
    calls = _reply(monkeypatch, httpx2.Response(200, json=[]))
    assert ps.run(tmp_path / "out", NOW) == 0
    assert calls == [] and not (tmp_path / "out").exists()


@pytest.mark.parametrize(
    "response",
    [
        httpx2.Response(500),
        httpx2.Response(200, json={"detail": {"error": "daily_limit_exceeded"}}),
        httpx2.Response(200, json=[{"id": "../x"}]),
        httpx2.Response(200, text="not json"),
    ],
    ids=["server error", "not a list", "unsafe id", "not json"],
)
def test_a_bad_reply_fails_soft_and_saves_nothing(tmp_path, monkeypatch, with_key, response):
    _reply(monkeypatch, response)
    assert ps.run(tmp_path, NOW) == 0
    assert len(_runs._soft_failures) == 1
    assert not any(tmp_path.glob("2026*Z"))


def test_the_key_never_reaches_the_log_or_the_recorded_error(
    tmp_path, monkeypatch, capsys, with_key
):
    _reply(monkeypatch, httpx2.ConnectError(f"cannot reach {ps.ODDS_URL}?apiKey={KEY}"))
    assert ps.run(tmp_path, NOW) == 0
    printed = capsys.readouterr().out
    assert "ConnectError" in printed and KEY not in printed
    assert _runs._soft_failures and all(KEY not in f for f in _runs._soft_failures)


def test_prop_points_never_reads_the_propline_archive(tmp_path, monkeypatch, with_key):
    _reply(monkeypatch, httpx2.Response(200, json=[_event("918901")]))
    ps.run(tmp_path / "propline", NOW)
    assert so.ODDS_DIR.name == "odds" and ps.PROPLINE_DIR.name == "propline"
    assert prop_points.read_snapshots(tmp_path / "propline").is_empty()  # .json.gz is not read
    assert prop_points.read_snapshots(tmp_path / "odds").is_empty()


@pytest.mark.parametrize("archive", ["propline", "endzone"])
def test_no_other_module_reads_the_shadow_archives(archive):
    writers = {"propline_snapshot.py", "endzone_backfill.py", "pipeline.py"}
    readers = [
        str(path.relative_to(SRC))
        for path in SRC.rglob("*.py")
        if path.name not in writers and archive in path.read_text().lower()
    ]
    assert readers == []
