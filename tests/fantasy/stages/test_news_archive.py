import json
import os
from datetime import datetime
from pathlib import Path
from typing import Any

import polars as pl
import pytest
from store_fixture import write_rows

from fantasy import store
from fantasy.archive_tables import NEW_ARCHIVE_TABLES
from fantasy.sources import sleeper
from fantasy.sources.sleeper import SleeperError
from fantasy.stages import news_archive as na

# synthetic players-file entries in Sleeper's shape (not real players)
RAW: dict[str, dict[str, Any]] = {
    "1": {
        "position": "RB",
        "team": "KC",
        "status": "Active",
        "injury_status": "Questionable",
        "injury_body_part": "Ankle",
        "injury_notes": "Sprain",
        "injury_start_date": None,
        "practice_participation": "Limited",
        "depth_chart_position": "RB",
        "depth_chart_order": 1,
        "news_updated": 1792854657306,
        "team_changed_at": None,
    },
    "2": {"position": "WR", "team": None, "status": "Inactive", "depth_chart_order": "2"},
    "3": {"position": "K", "team": "KC", "status": "Active"},
    "4": {"position": "DEF", "team": "KC"},
}


def write_cache(data_dir: Path, raw: dict, day: str) -> None:
    cache = data_dir / "raw" / "sleeper_players_cache.json"
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(raw))
    stamp = datetime.fromisoformat(f"{day}T15:00:00+00:00").timestamp()
    os.utime(cache, (stamp, stamp))


def test_status_frame_keeps_skill_players_and_the_fields_sync_sleeper_drops() -> None:
    df = na.status_frame(RAW, "2026-10-26T15:00:00+00:00")
    assert list(df.columns) == list(store.SCHEMAS["sleeper_player_status"])
    assert sorted(df["sleeper_id"]) == ["1", "2"]  # K and DEF are left out
    first = df.filter(df["sleeper_id"] == "1").row(0, named=True)
    assert first["injury_notes"] == "Sprain" and first["practice_participation"] == "Limited"
    assert first["depth_chart_order"] == 1 and first["news_updated"] == 1792854657306
    second = df.filter(df["sleeper_id"] == "2").row(0, named=True)
    assert second["depth_chart_order"] == 2 and second["injury_status"] is None


def test_run_appends_at_most_one_snapshot_per_day_stamped_with_the_files_fetch_time(
    tmp_path: Path,
) -> None:
    write_cache(tmp_path, RAW, "2026-10-25")
    assert na.run(tmp_path) == 2
    assert na.run(tmp_path) == 0  # same day: skipped
    write_cache(tmp_path, RAW, "2026-10-26")
    assert na.run(tmp_path) == 2
    archive = store.read_table("sleeper_player_status", "archive", tmp_path)
    assert archive.height == 4  # appended, not replaced
    assert sorted(archive["fetched_at"].unique()) == [
        "2026-10-25T15:00:00+00:00",
        "2026-10-26T15:00:00+00:00",
    ]


def test_a_missing_or_broken_players_file_fails_soft_and_keeps_the_archive(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert na.run(tmp_path) == 0  # no players file yet
    assert "warning" in capsys.readouterr().out
    write_cache(tmp_path, RAW, "2026-10-25")
    assert na.run(tmp_path) == 2
    cache = tmp_path / "raw" / "sleeper_players_cache.json"
    cache.write_text("{not json")
    assert na.run(tmp_path) == 0
    assert "warning" in capsys.readouterr().out
    assert store.read_table("sleeper_player_status", "archive", tmp_path).height == 2


def _start_archive(data_dir: Path) -> None:
    """The new tables as `python -m fantasy.archive_tables` leaves them on a deployed server."""
    for name in (na.TRENDING, na.WAIVERS):
        store.write_table(name, pl.DataFrame(schema=store.SCHEMAS[name]), "archive", data_dir)


def _trending(data_dir: Path, fetched_at: str) -> None:
    rows = [
        {"fetched_at": fetched_at, "kind": "add", "sleeper_id": "1", "count": 900},
        {"fetched_at": fetched_at, "kind": "drop", "sleeper_id": "2", "count": 40},
    ]
    store.write_table(
        "trending", pl.DataFrame(rows, schema=store.SCHEMAS["trending"]), "raw", data_dir
    )


class FakeSleeper:
    """Sleeper's rosters reply per league (synthetic); a missing league is refused."""

    def __init__(self, replies: dict[str, Any]) -> None:
        self.replies, self.calls = replies, 0

    def __call__(self, path: str) -> Any:
        self.calls += 1
        league_id = path.split("/")[2]
        if league_id not in self.replies:
            raise SleeperError(f"refused {path}")
        return self.replies[league_id]


def test_trending_is_copied_once_per_day_of_its_fetch(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(sleeper, "fetch", FakeSleeper({}))
    _start_archive(tmp_path)
    _trending(tmp_path, "2026-12-09T11:00:00+00:00")
    assert na.run(tmp_path) == 2  # status and waivers have no input here and fail soft
    _trending(tmp_path, "2026-12-09T23:45:00+00:00")
    assert na.run(tmp_path) == 0  # same day: skipped
    _trending(tmp_path, "2026-12-10T06:00:00+00:00")
    assert na.run(tmp_path) == 2
    archive = store.read_archive(na.TRENDING, tmp_path)
    assert list(archive.columns) == list(store.SCHEMAS[na.TRENDING])
    assert (
        archive["fetched_at"].str.slice(0, 10).to_list() == ["2026-12-09"] * 2 + ["2026-12-10"] * 2
    )


def test_waiver_positions_once_a_day_and_one_bad_league_does_not_stop_the_rest(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    rosters = [
        {"roster_id": 1, "settings": {"waiver_position": 3}},
        {"roster_id": 2, "settings": {"waiver_position": "1"}},
        {"roster_id": 3, "settings": None},
    ]
    fake = FakeSleeper({"L1": rosters, "L3": {"error": "not a list"}})  # L2 refused
    monkeypatch.setattr(sleeper, "fetch", fake)
    _start_archive(tmp_path)
    rows = [{"league_id": i, "current_week": 14} for i in ("L1", "L2", "L3")]
    write_rows(tmp_path, "leagues", rows)
    assert na.run(tmp_path) == 3
    out = capsys.readouterr().out
    assert "league L2 skipped" in out and "league L3 skipped" in out
    archive = store.read_archive(na.WAIVERS, tmp_path)
    assert archive.select("league_id", "roster_id", "waiver_position").rows() == [
        ("L1", 1, 3),
        ("L1", 2, 1),
        ("L1", 3, None),
    ]
    assert fake.calls == 3
    assert na.run(tmp_path) == 0  # same UTC day: only the leagues still missing are asked again
    assert fake.calls == 5
    fake.replies["L2"] = rosters[:1]
    assert na.run(tmp_path) == 1  # L2 recovers the same day
    assert fake.calls == 7
    archive = store.read_archive(na.WAIVERS, tmp_path)
    assert sorted(archive["league_id"].unique().to_list()) == ["L1", "L2"]


def test_the_new_tables_are_written_empty_by_the_deploy() -> None:
    assert {na.TRENDING, na.WAIVERS, "fleaflicker_proj_snapshots"} <= set(NEW_ARCHIVE_TABLES)
