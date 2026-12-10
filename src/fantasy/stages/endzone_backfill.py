"""Buy EndzoneAPI's closing player props for 2025 regular-season games with the free monthly
credits, for later research. Archive only: no stage reads data/archive/endzone/.

`get_player_props` with a game id returns every book's closing line (the last capture before
kickoff) for every player in that game: passing, rushing and receiving yards, receptions, passing
TDs, completions, attempts, interceptions and anytime TD from seven books including Pinnacle.
A played game costs 20 credits (accounts opened from 2026-10-30). Each full and daily run buys the
games not yet bought, week ascending, while the balance stays at or above CREDIT_FLOOR, and stops
at a 402 (no credits) or 429. The free plan tops the balance up to 500 within about 3 days after
each monthly anniversary of the signup, so this buys about 24 games a month.

Files: data/archive/endzone/<season>/<game id>.json.gz (the response body as received, gzipped;
the first run's files are plain .json) and
data/archive/endzone/ledger.csv, one row per paid call, so a game is never bought twice (a game
file counts as bought too). The balance comes from the last call's X-Credits-Remaining header;
when the ledger's latest reading is older than BALANCE_TTL, one list_teams call (1 credit) reads
it. Terms (endzoneapi.com/terms, checked 2026-12-10): storing the data and using it for research
are allowed; redistributing it as a feed or dataset is not. Without ENDZONE_API_KEY it does nothing.

Run: uv run python -m fantasy.stages.endzone_backfill
"""

import csv
import gzip
import json
import re
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx2
import polars as pl

from fantasy import store
from fantasy._runs import note_soft_failure
from fantasy.stages.snapshot_odds import api_key, redact

KEY_NAME = "ENDZONE_API_KEY"
BASE = "https://mcp.endzoneapi.com/v1"
SEASON = 2025
GAME_COST = 20  # a played game
CREDIT_FLOOR = 10
BALANCE_TTL = timedelta(days=3)
PAUSE_SECONDS = 7.0  # 10 requests a minute while the balance is under 100 credits (docs)
TIMEOUT_S = 60
GAME_ID = re.compile(r"\d{4}_\d{2}_[A-Z]{2,3}_[A-Z]{2,3}", re.ASCII)  # becomes a file name
LEDGER_FIELDS = ("fetched_at", "call", "game_id", "credits_used", "credits_remaining")
ENDZONE_DIR = store.DATA_DIR / "archive" / "endzone"


class OutOfCredits(Exception):
    """402: the balance is empty. Not a failure: the run stops buying."""


def call(tool: str, body: dict[str, str], key: str) -> httpx2.Response:
    """POST one tool. Raises OutOfCredits on 402 and RuntimeError (without the key) otherwise."""
    resp = httpx2.post(f"{BASE}/{tool}", json=body, headers={"x-api-key": key}, timeout=TIMEOUT_S)
    if resp.status_code == 402:
        raise OutOfCredits(tool)
    if resp.is_error:
        raise RuntimeError(f"EndzoneAPI returned {resp.status_code} for {tool}")
    return resp


def credits_left(resp: httpx2.Response) -> int:
    value = resp.headers.get("x-credits-remaining")
    if value is None:
        raise RuntimeError("EndzoneAPI sent no X-Credits-Remaining header")
    return int(float(value))


def read_ledger(out_dir: Path) -> list[dict[str, str]]:
    path = out_dir / "ledger.csv"
    if not path.exists():
        return []
    with path.open(newline="") as f:
        return list(csv.DictReader(f))


def append_ledger(out_dir: Path, row: dict[str, str]) -> None:
    path = out_dir / "ledger.csv"
    new = not path.exists()
    with path.open("a", newline="") as f:
        writer = csv.DictWriter(f, LEDGER_FIELDS)
        if new:
            writer.writeheader()
        writer.writerow(row)


def bought(out_dir: Path, ledger: list[dict[str, str]]) -> set[str]:
    files = {p.name.split(".")[0] for p in (out_dir / str(SEASON)).glob("*.json*")}
    return files | {r["game_id"] for r in ledger if r["game_id"]}


def pending_games(schedule: pl.DataFrame, done: set[str]) -> list[str]:
    """This season's regular-season games not yet bought, by week, then game id."""
    games = schedule.filter((pl.col("season") == SEASON) & (pl.col("game_type") == "REG")).sort(
        "week", "game_id"
    )
    return [g for g in games["game_id"] if g not in done and GAME_ID.fullmatch(g)]


def cached_balance(ledger: list[dict[str, str]], now: datetime) -> int | None:
    """The latest recorded balance, or None when there is none from the last BALANCE_TTL."""
    if not ledger:
        return None
    last = ledger[-1]
    if now - datetime.fromisoformat(last["fetched_at"]) > BALANCE_TTL:
        return None
    return int(last["credits_remaining"])


def _record(out_dir: Path, now: datetime, tool: str, game: str, resp: httpx2.Response) -> int:
    left = credits_left(resp)
    used = resp.headers.get("x-credits-used", "")
    append_ledger(
        out_dir,
        {
            "fetched_at": now.isoformat(timespec="seconds"),
            "call": tool,
            "game_id": game,
            "credits_used": used,
            "credits_remaining": str(left),
        },
    )
    return left


def buy(games: list[str], key: str, out_dir: Path, balance: int | None) -> None:
    """Buy games in order while the balance allows."""
    if balance is None:
        balance = _record(out_dir, datetime.now(UTC), "list_teams", "", call("list_teams", {}, key))
    for game in games:
        if balance - GAME_COST < CREDIT_FLOOR:
            print(f"{balance} credits left, floor {CREDIT_FLOOR}: stopping")
            break
        resp = call("get_player_props", {"game_id": game}, key)
        path = out_dir / str(SEASON) / f"{game}.json.gz"
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(f"{game}.part")  # a killed write must not leave a file that counts
        part.write_bytes(gzip.compress(resp.content))  # paid for: kept as received
        part.replace(path)
        balance = _record(out_dir, datetime.now(UTC), "get_player_props", game, resp)
        props = json.loads(resp.text).get("data", {}).get("props")
        if not isinstance(props, list):
            raise RuntimeError(f"EndzoneAPI's reply for {game} has no props list")
        print(f"{game}: {len(props)} prop rows; {balance} credits left")
        time.sleep(PAUSE_SECONDS)


def run(
    data_dir: Path | None = None, out_dir: Path = ENDZONE_DIR, now: datetime | None = None
) -> int:
    """Games bought this run; failures other than an empty balance are recorded soft."""
    try:
        key = api_key(name=KEY_NAME)
    except RuntimeError as err:
        print(f"{err}; no EndzoneAPI backfill")
        return 0
    out_dir.mkdir(parents=True, exist_ok=True)
    ledger = read_ledger(out_dir)
    schedule = store.read_table("nfl_schedules", "raw", data_dir)
    games = pending_games(schedule, bought(out_dir, ledger))
    if not games:
        print(f"every {SEASON} regular-season game is bought")
        return 0
    balance = cached_balance(ledger, now or datetime.now(UTC))
    if balance is not None and balance - GAME_COST < CREDIT_FLOOR:
        print(f"{balance} credits left at the last reading, floor {CREDIT_FLOOR}: nothing bought")
        return 0
    try:
        buy(games, key, out_dir, balance)
    except OutOfCredits:
        print("EndzoneAPI: no credits left (402); stopping")
    except (httpx2.HTTPError, OSError, RuntimeError, ValueError, AttributeError) as err:
        message = redact(repr(err), key)
        print(f"warning: EndzoneAPI backfill stopped: {message}")
        note_soft_failure(f"endzone_backfill: {message}")
    saved = len(games) - len(pending_games(schedule, bought(out_dir, read_ledger(out_dir))))
    print(f"bought {saved} games; {len(games) - saved} of {SEASON} still to buy")
    return saved


if __name__ == "__main__":
    run()
