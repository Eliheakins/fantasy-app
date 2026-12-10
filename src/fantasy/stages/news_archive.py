"""Archive a daily snapshot of Sleeper's status fields for skill players.

Sleeper serves only the current injury notes, practice status, depth chart order and news
timestamps, and sync_sleeper keeps none of them, so a history exists only if it is kept here, for
research/news_residual_check.py. Reads the players file sync_sleeper caches (no API call), so run
it after sync_sleeper. At most one snapshot per calendar day (UTC) of the file's fetch; fetched_at
is the file's fetch time, so a file kept from yesterday is not stamped as today's. Fails soft: a
missing or broken file logs a warning and the rest of `make refresh` runs on.

Two more daily histories, for tests that cannot be backfilled (each fails soft on its own):
- `trending_history`: a copy of the raw `trending` table sync_sleeper wrote (Sleeper's top 50 adds
  and drops over its default 24-hour lookback; no API call), once per UTC day of its fetch.
- `waiver_position_history`: each roster's waiver priority, one `/league/<id>/rosters` call per
  league in the raw `leagues` table, once per UTC day. Data from Sleeper's API (read-only).

RotoWire's NFL news RSS is not archived: its terms forbid archiving content by automated means
(Article VI, https://www.rotowire.com/termsandconditions.php, checked 2026-10-26).

Run: uv run python -m fantasy.stages.news_archive
"""

import json
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import polars as pl

from fantasy import store
from fantasy._runs import note_soft_failure
from fantasy.sources import sleeper
from fantasy.stages.sync_sleeper import ISOLATED_ERRORS, PLAYERS_CACHE, as_int

TABLE = "sleeper_player_status"
TRENDING = "trending_history"
WAIVERS = "waiver_position_history"
INT_FIELDS = {"depth_chart_order", "news_updated"}


def _str(value: Any) -> str | None:
    return None if value is None else str(value)


def status_frame(raw: dict[str, dict[str, Any]], fetched_at: str) -> pl.DataFrame:
    """One row per skill player in the players file, with the archived fields."""
    fields = [c for c in store.SCHEMAS[TABLE] if c not in ("sleeper_id", "fetched_at")]
    rows = [
        {
            "sleeper_id": str(player_id),
            **{f: (as_int if f in INT_FIELDS else _str)(p.get(f)) for f in fields},
            "fetched_at": fetched_at,
        }
        for player_id, p in raw.items()
        if p.get("position") in store.SKILL
    ]
    return pl.DataFrame(rows, schema=store.SCHEMAS[TABLE])


def waiver_frame(league_id: str, rosters: list[dict[str, Any]], fetched_at: str) -> pl.DataFrame:
    """Each roster's waiver priority from Sleeper's rosters reply (null when it has none)."""
    rows = [
        {
            "league_id": league_id,
            "fetched_at": fetched_at,
            "roster_id": as_int(r["roster_id"]),
            "waiver_position": as_int((r.get("settings") or {}).get("waiver_position")),
        }
        for r in rosters
    ]
    return pl.DataFrame(rows, schema=store.SCHEMAS[WAIVERS])


def _append_once(
    table: str, day: str, build: Callable[[], pl.DataFrame], data_dir: Path | None
) -> int:
    """Append `build()` to the archive table unless it holds rows fetched on `day` (UTC date);
    `build` runs only when needed, so a skipped day makes no API call. Returns rows added."""
    old = store.read_archive(table, data_dir)
    if old["fetched_at"].str.starts_with(day).any():
        print(f"{table}: a snapshot from {day} is already archived")
        return 0
    new = build()
    store.write_table(table, store.with_archive(table, new, data_dir), "archive", data_dir)
    return new.height


def _status(data_dir: Path | None) -> int:
    cache = store.resolve(data_dir) / "raw" / PLAYERS_CACHE.name
    fetched = datetime.fromtimestamp(cache.stat().st_mtime, UTC)
    stamp = fetched.isoformat(timespec="seconds")
    return _append_once(
        TABLE,
        fetched.date().isoformat(),
        lambda: status_frame(json.loads(cache.read_text()), stamp),
        data_dir,
    )


def _trending(data_dir: Path | None) -> int:
    raw = store.read_table("trending", "raw", data_dir)
    if raw.is_empty():
        raise ValueError("the raw trending table is empty")
    day = str(raw["fetched_at"].max())[:10]
    return _append_once(TRENDING, day, lambda: raw, data_dir)


def _waivers(data_dir: Path | None) -> int:
    """Today's waiver positions for each league that has none yet (UTC day), so a league that
    failed earlier today is asked again. Appended without `with_archive`: a same-run retry must
    keep the leagues it already saved, and only missing leagues are fetched, so none repeats."""
    now = datetime.now(UTC).isoformat(timespec="seconds")
    old = store.read_archive(WAIVERS, data_dir)
    done = set(old.filter(pl.col("fetched_at").str.starts_with(now[:10]))["league_id"].to_list())
    league_ids = store.read_table("leagues", "raw", data_dir)["league_id"].unique().sort()
    missing = [lid for lid in league_ids if lid not in done]
    if not missing:
        print(f"{WAIVERS}: every league has a snapshot from {now[:10]}")
        return 0
    frames = [old]
    for league_id in missing:
        try:
            frames.append(
                waiver_frame(league_id, sleeper.fetch(f"/league/{league_id}/rosters"), now)
            )
        except ISOLATED_ERRORS as err:  # one league gone must not end everyone's history
            print(f"warning: {WAIVERS} league {league_id} skipped: {err!r}")
            note_soft_failure(f"{WAIVERS} league {league_id}: {err!r}")
    if len(frames) == 1:
        return 0
    store.write_table(WAIVERS, pl.concat(frames), "archive", data_dir)
    return sum(f.height for f in frames[1:])


SNAPSHOTS: dict[str, Callable[[Path | None], int]] = {
    TABLE: _status,
    TRENDING: _trending,
    WAIVERS: _waivers,
}


def run(data_dir: Path | None = None) -> int:
    """Append today's snapshot of each table that has none yet; returns rows added. A table that
    fails is logged and skipped (soft failure), the others still run."""
    added = 0
    for table, snap in SNAPSHOTS.items():
        try:
            added += snap(data_dir)
        except Exception as err:  # noqa: BLE001 - fail soft: the archive is optional, refresh runs on
            print(f"warning: {table} snapshot skipped: {err!r}")
            note_soft_failure(f"{table}: {err!r}")
    return added


if __name__ == "__main__":
    print(f"{run()} rows added to the archive")
