"""Shadow archive of PropLine's NFL player props (free tier, 1,000 requests a day), kept for a later
comparison with The Odds API's lines. Archive only: no stage reads data/archive/propline/, and
prop_points reads only data/archive/odds/ (tests/fantasy/stages/test_propline_snapshot.py).

One bulk call a run (full and daily runs) returns every upcoming NFL game with MARKETS from BOOKS.
Each game is saved as <event id>.json.gz under data/archive/propline/<UTC stamp>/, the layout of
snapshot_odds, gzipped because a run is about 18 MB of JSON (about 0.5 MB gzipped). The full board
without the book filter was 69 MB on 2026-12-10, mostly DFS pick'em and exchange ladders.

Shape (checked 2026-12-10): The Odds API's event (id, commence_time, home_team, away_team,
bookmakers -> markets -> outcomes with name, description, price, point) plus extra fields. Over and
Under lines read like the Odds API's; anytime-TD outcomes are named for the player rather than
"Yes" (Pinnacle prices it as Over and Under 0.5), and milestone ladders ("250+ Passing Yards") have
no point. Terms (prop-line.com/terms#data-use): storing data locally for research is allowed;
republishing it and sharing the key are not. Without PROPLINE_API_KEY it does nothing.

Run: uv run python -m fantasy.stages.propline_snapshot
"""

import gzip
import json
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx2

from fantasy import store
from fantasy._runs import note_soft_failure
from fantasy.stages.snapshot_odds import api_key, redact

KEY_NAME = "PROPLINE_API_KEY"
ODDS_URL = "https://api.prop-line.com/v1/sports/americanfootball_nfl/odds"
MARKETS = (
    "player_pass_yds",
    "player_pass_tds",
    "player_pass_interceptions",
    "player_pass_completions",
    "player_pass_attempts",
    "player_rush_yds",
    "player_rush_tds",
    "player_rush_attempts",
    "player_reception_yds",
    "player_receptions",
    "player_reception_tds",
    "player_anytime_td",
    "player_2plus_td",
    "player_field_goals_made",
    "player_extra_points_made",
    "player_kicking_points",
)
# The Odds API's US sportsbooks that PropLine carries on the free tier, plus Pinnacle.
BOOKS = (
    "draftkings",
    "fanduel",
    "betmgm",
    "fanatics",
    "betrivers",
    "bovada",
    "thescorebet",
    "betonlineag",
    "lowvig",
    "pinnacle",
)
TIMEOUT_S = 120
EVENT_ID = re.compile(r"[A-Za-z0-9]+", re.ASCII)  # becomes a file name
PROPLINE_DIR = store.DATA_DIR / "archive" / "propline"


def fetch(key: str) -> tuple[list[dict[str, Any]], str | None]:
    """Every upcoming game's props, and the requests left today. Raises without the key."""
    resp = httpx2.get(
        ODDS_URL,
        params={
            "markets": ",".join(MARKETS),
            "bookmakers": ",".join(BOOKS),
            "oddsFormat": "american",
        },
        headers={"X-API-Key": key},
        timeout=TIMEOUT_S,
    )
    if resp.is_error:
        raise RuntimeError(f"PropLine returned {resp.status_code} for /odds")
    events = resp.json()
    if not isinstance(events, list) or not all(
        isinstance(e, dict) and EVENT_ID.fullmatch(str(e.get("id", ""))) for e in events
    ):
        raise RuntimeError("PropLine returned a body that is not a list of events")
    return events, resp.headers.get("x-daily-remaining")


def save(events: list[dict[str, Any]], now: datetime, out_dir: Path) -> Path:
    """One gzipped file per game in a stamped folder; only a finished folder gets the plain name."""
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    partial = out_dir / f"{stamp}.partial"
    partial.mkdir(parents=True, exist_ok=True)
    for event in events:
        (partial / f"{event['id']}.json.gz").write_bytes(gzip.compress(json.dumps(event).encode()))
    out = out_dir / stamp
    partial.rename(out)
    return out


def run(out_dir: Path = PROPLINE_DIR, now: datetime | None = None) -> int:
    """Games saved; 0 without a key, without games, or after a failure (recorded soft)."""
    try:
        key = api_key(name=KEY_NAME)
    except RuntimeError as err:
        print(f"{err}; no PropLine snapshot")
        return 0
    try:
        events, left = fetch(key)
        if not events:
            print("PropLine lists no upcoming NFL games; nothing saved")
            return 0
        out = save(events, now or datetime.now(UTC), out_dir)
    except (httpx2.HTTPError, OSError, RuntimeError, ValueError) as err:
        message = redact(repr(err), key)
        print(f"warning: PropLine snapshot skipped: {message}")
        note_soft_failure(f"propline_snapshot: {message}")
        return 0
    print(f"saved {len(events)} games to {out}; PropLine requests left today: {left}")
    return len(events)


if __name__ == "__main__":
    run()
