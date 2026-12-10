"""Archive Fleaflicker's weekly projections each full or daily run, for a 2027 held-out test.

Nothing reads this table in the live model: it is kept apart from `outside_proj_snapshots`, which
prop_points scores whole into `proj_outside` and several research scripts read whole. Fleaflicker
shows only the current week's projections, so a history exists only if it is kept from now on.

Source: the public leaders page (`/nfl/leaders`, weekly projections, 20 rows a page). Not the JSON
API: robots.txt disallows `/api/`, and its player listing needs a league id. The terms have no
clause on automated access or storage (checked 2026-12-10; decisions log 2026-10-26). robots.txt
asks for a 1-second crawl delay; this waits PAUSE_SECONDS between requests, PAGES pages per skill
position and UNIT_PAGES for K and DEF (16 requests a run). Each page fails soft: a site change
logs a warning and the rest of `make refresh` runs on. Stats use Sleeper's keys; `points` is
the site's default scoring.

Run: uv run python -m fantasy.stages.fleaflicker_projections
"""

import json
import re
import time
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx2
import polars as pl

from fantasy import store
from fantasy._runs import note_soft_failure
from fantasy.config import load_config
from fantasy.stages.crosswalk import norm_team
from fantasy.stages.outside_projections import USER_AGENT, _text

TABLE = "fleaflicker_proj_snapshots"
LEADERS_URL = "https://www.fleaflicker.com/nfl/leaders"
POSITION_CODE = {
    "QB": 4,
    "RB": 1,
    "WR": 2,
    "TE": 8,
    "K": 16,
    "DEF": 256,
}  # page filter (D/ST is 256)
WEEKLY_PROJECTIONS = 7  # statType and sortMode of the weekly projections view
PAGE_ROWS = 20
PAGES = 3  # top 60 per position
UNIT_PAGES = 2  # K and DEF: 40 rows covers every team
PAUSE_SECONDS = 3.0
# (column group, column) -> Sleeper stat key. Left out: Misc TD and Yd (all-purpose totals) and
# Receiving Tar, which equalled Rec on every row sampled 2026-12-10 (no targets projection)
STAT_KEYS = {
    ("Passing", "Cmp"): "pass_cmp",
    ("Passing", "Att"): "pass_att",
    ("Passing", "Yd"): "pass_yd",
    ("Passing", "TD"): "pass_td",
    ("Passing", "INT"): "pass_int",
    ("Rushing", "Att"): "rush_att",
    ("Rushing", "Yd"): "rush_yd",
    ("Rushing", "TD"): "rush_td",
    ("Receiving", "Rec"): "rec",
    ("Receiving", "Yd"): "rec_yd",
    ("Receiving", "TD"): "rec_td",
    ("Misc", "Fum"): "fum",
    ("Kicking", "FG"): "fgm",  # made; the two Att columns share a name, so attempts are left out
    ("Kicking", "XP"): "xpm",
    ("Defense", "INT"): "int",
    ("Defense", "Sack"): "sack",
    ("Defense", "FF"): "ff",
    ("Defense", "FR"): "fum_rec",
    ("Defense", "TD"): "def_td",
    ("Team Defense", "Pts"): "pts_allow",
    ("Team Defense", "Yd"): "yds_allow",
}
POINTS = ("Fantasy", "FPts")
_RUSH = {"rush_att", "rush_yd", "rush_td"}
REQUIRED = {
    "QB": {"pass_att", "pass_yd", "pass_td", "pass_int"} | _RUSH,
    **dict.fromkeys(("RB", "WR", "TE"), _RUSH | {"rec", "rec_yd", "rec_td"}),
    "K": {"fgm", "xpm"},
    "DEF": {"int", "sack", "pts_allow", "yds_allow"},
}
_HEAD = re.compile(r"<thead>(.*?)</thead>", re.S)
_ROW = re.compile(r"<tr[^>]*>(.*?)</tr>", re.S)
_CELL = re.compile(r"<t([dh])([^>]*)>(.*?)</t\1>", re.S)
_SPAN = re.compile(r'colspan="(\d+)"')
_LABEL = re.compile(r"week=(\d+)&amp;season=(\d{4})&amp;projected=true")
_PLAYER_ID = re.compile(r'href="/nfl/players/[^"]*-(\d+)"')
_FIELDS = {
    "name": re.compile(r'class="player-text"[^>]*>([^<]+)<'),
    "position": re.compile(r'class="position"[^>]*>([^<]+)<'),
    "team": re.compile(r'class="player-team">([^<]*)<'),
}

Fetcher = Callable[[str, int], str]  # (position, row offset) -> page body


def _number(text: str) -> float | None:
    try:
        return float(text.replace(",", ""))
    except ValueError:  # a dash for no projection
        return None


def _cells(row: str) -> list[tuple[str, str]]:
    """(attributes, inner html) of each cell, without the spacer columns."""
    return [(a, body) for _, a, body in _CELL.findall(row) if "horizontal-spacer" not in a]


def page_label(page: str) -> tuple[int, int]:
    """The (season, week) the page projects, from its per-player projection links."""
    label = _LABEL.search(page)
    if label is None:
        raise ValueError("page has no projected season and week")
    return int(label.group(2)), int(label.group(1))


def columns(page: str) -> list[tuple[str, str]]:
    """(group, column) of every data column: the group row's spans over the column row."""
    head = _HEAD.search(page)
    if head is None:
        raise ValueError("page has no table header")
    groups_row, leaves_row = _ROW.findall(head.group(1))[:2]
    groups = []
    for attrs, body in _cells(groups_row):
        span = _SPAN.search(attrs)
        name = re.sub(r"^Projected | Week \d+$", "", _text(body))
        groups += [name] * (int(span.group(1)) if span else 1)
    leaves = [_text(body) for _, body in _cells(leaves_row)]
    if len(groups) != len(leaves):
        raise ValueError(f"header groups {groups} do not span columns {leaves}")
    return list(zip(groups, leaves, strict=True))


def parse_page(page: str, position: str) -> list[dict[str, Any]]:
    """Rows of one leaders page: source_id, name, team, position, stats (Sleeper keys), points.
    Raises ValueError when a needed column is missing or a row does not fit the header."""
    cols = columns(page)
    missing = REQUIRED[position] - {STAT_KEYS[c] for c in cols if c in STAT_KEYS}
    if missing or POINTS not in cols:
        raise ValueError(f"Fleaflicker {position}: columns {cols} lack {sorted(missing)} or points")
    body = page[page.index("</thead>") :]
    rows = []
    for row in _ROW.findall(body):
        player = _PLAYER_ID.search(row)
        if player is None:
            continue  # the pager row
        cells = [_text(c) for _, c in _cells(row)]
        if len(cells) != len(cols):
            raise ValueError(f"Fleaflicker {position}: row with {len(cells)} cells: {cells}")
        values = dict(zip(cols, cells, strict=True))
        fields = {
            k: (m.group(1).strip() if (m := p.search(row)) else None) for k, p in _FIELDS.items()
        }
        if fields["name"] is None:  # a markup change would otherwise archive nameless rows
            raise ValueError(f"Fleaflicker {position}: row without a player name")
        stats = {
            key: number
            for col, key in STAT_KEYS.items()
            if col in values and (number := _number(values[col])) is not None
        }
        rows.append(
            {
                "source_id": player.group(1),
                "name": fields["name"],
                "team": norm_team(fields["team"]),
                "position": fields["position"],
                "stats": json.dumps(stats, sort_keys=True),
                "points": _number(values[POINTS]),
            }
        )
    if not rows:
        raise ValueError(f"Fleaflicker {position}: no player rows")
    return rows


def fetch_page(position: str, offset: int) -> str:
    params = {
        "statType": WEEKLY_PROJECTIONS,
        "sortMode": WEEKLY_PROJECTIONS,
        "position": POSITION_CODE[position],
    }
    if offset:
        params["tableOffset"] = offset
    resp = httpx2.get(LEADERS_URL, params=params, headers={"User-Agent": USER_AGENT}, timeout=30)
    resp.raise_for_status()
    return resp.text


def snapshot(fetch: Fetcher, season: int, fetched_at: str, pause: float) -> pl.DataFrame:
    """Every position's top PAGES pages; a page that fails is logged and ends that position."""
    rows: list[dict[str, Any]] = []
    first = True
    for position in POSITION_CODE:
        pages = UNIT_PAGES if position in ("K", "DEF") else PAGES
        seen: set[str] = set()
        for offset in range(0, pages * PAGE_ROWS, PAGE_ROWS):
            if not first:
                time.sleep(pause)
            first = False
            try:
                page = fetch(position, offset)
                page_season, week = page_label(page)
                if page_season != season:  # an off-season page must not be filed as this season
                    raise ValueError(f"page is for season {page_season}, not {season}")
                parsed = parse_page(page, position)
                ids = {r["source_id"] for r in parsed}
                if ids & seen:  # the pager ignored the offset
                    raise ValueError("pager returned a page already read")
                seen |= ids
            except Exception as err:  # noqa: BLE001 - fail soft: a site change must not stop refresh
                print(f"warning: fleaflicker {position} offset {offset} skipped: {err!r}")
                note_soft_failure(f"fleaflicker {position}: {err!r}")
                break
            stamp = {"fetched_at": fetched_at, "season": season, "week": week}
            rows += [stamp | r for r in parsed]
            if len(parsed) < PAGE_ROWS:
                break
    return pl.DataFrame(rows, schema=store.SCHEMAS[TABLE])


def run(
    data_dir: Path | None = None, fetch: Fetcher = fetch_page, pause: float = PAUSE_SECONDS
) -> int:
    """Append this week's Fleaflicker projections to the archive; returns the rows added."""
    fetched_at = datetime.now(UTC).isoformat(timespec="seconds")
    new = snapshot(fetch, load_config().season, fetched_at, pause)
    if new.is_empty():
        return 0
    store.write_table(TABLE, store.with_archive(TABLE, new, data_dir), "archive", data_dir)
    return new.height


if __name__ == "__main__":
    print(f"{run()} rows added to the archive")
