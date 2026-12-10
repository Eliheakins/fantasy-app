"""Does Sleeper's players file mark inactive players Out by the Sunday 11:45 ET refresh?

From week 15 of 2026 the Sunday full run moved from 08:00 to 11:45 ET and the day's one players
pull waits until 11:40 (`sync_sleeper.players_due`), after the 1 pm inactive lists (11:30).
Population: players Questionable in the last archived Sleeper status before the game's day who
then did not play a 1 pm Sunday game (no offensive snaps although the game is final). Measure:
the share whose last archived status before kickoff on game day is Out, IR or Doubtful.

Rule (set 2026-12-10, before any 11:45 data exists): if the share is 50% or more over weeks 15
to 17, a separate, pre-registered change may set those players' chance of playing to 0. Below
50%, the Sleeper part of the move buys nothing and the reason to keep the slot is the props.
Weeks 8 to 13 (morning files) are printed as the comparison.
"""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import polars as pl

from fantasy import store

ET = ZoneInfo("America/New_York")
OUT_STATUSES = ["Out", "IR", "Doubtful", "PUP", "Sus"]
SEASON = 2026
EARLY_SLOT = "13:00"


def one_pm_games() -> pl.DataFrame:
    """team, week, kickoff (ET) for Sunday 1 pm games."""
    sched = store.read_table("nfl_schedules", "raw").filter(
        (pl.col("season") == SEASON) & (pl.col("gametime") == EARLY_SLOT)
    )
    rows = []
    for g in sched.iter_rows(named=True):
        kick = datetime.fromisoformat(f"{g['gameday']}T{g['gametime']}").replace(tzinfo=ET)
        if kick.weekday() != 6:
            continue
        for team in (g["home_team"], g["away_team"]):
            rows.append({"team": team, "week": g["week"], "kickoff": kick})
    return pl.DataFrame(rows)


def status_at(snaps: pl.DataFrame, cutoff: datetime) -> pl.DataFrame:
    """Each player's last archived status fetched before `cutoff`."""
    return (
        snaps.filter(pl.col("fetched") < cutoff)
        .sort("fetched")
        .group_by("sleeper_id")
        .agg(pl.col("injury_status").last(), pl.col("fetched").last())
    )


def main() -> None:
    snaps = store.read_archive("sleeper_player_status").with_columns(
        pl.col("fetched_at").str.to_datetime(time_zone="UTC").dt.convert_time_zone(str(ET)).alias("fetched")
    )
    ids = store.read_table("id_map").select("sleeper_id", "gsis_id").drop_nulls()
    played = (
        store.read_table("nfl_snaps", "raw")
        .filter((pl.col("season") == SEASON) & (pl.col("offense_snaps") > 0))
        .select("gsis_id", "week")
        .unique()
    )
    final_weeks = set(played["week"].unique().to_list())
    out = []
    for (week, kickoff), teams in one_pm_games().group_by("week", "kickoff"):
        if week not in final_weeks:
            continue
        eve = kickoff.replace(hour=0, minute=0) - timedelta(seconds=1)
        before = status_at(snaps, eve).filter(pl.col("injury_status") == "Questionable")
        day = status_at(snaps, kickoff).rename({"injury_status": "day_status", "fetched": "day_fetched"})
        rows = (
            before.join(ids, on="sleeper_id")
            .join(snaps.select("sleeper_id", "team").unique("sleeper_id"), on="sleeper_id")
            .join(teams.select("team"), on="team", how="semi")
            .join(played.filter(pl.col("week") == week), on="gsis_id", how="anti")
            .join(day, on="sleeper_id", how="left")
        )
        if rows.is_empty():
            continue
        out.append(
            {
                "week": week,
                "inactive_questionable": rows.height,
                "marked_out_on_game_day": int(rows["day_status"].is_in(OUT_STATUSES).sum()),
                "latest_file_et": str(rows["day_fetched"].max()),
            }
        )
    if not out:
        print("no final 1 pm Sunday games with archived status yet")
        return
    table = pl.DataFrame(out).sort("week").with_columns(
        (pl.col("marked_out_on_game_day") / pl.col("inactive_questionable")).round(2).alias("share")
    )
    print(table)
    late = table.filter(pl.col("week") >= 15)
    if late.is_empty():
        print("weeks 15 to 17 not final yet: the rule waits for them")
        return
    share = late["marked_out_on_game_day"].sum() / late["inactive_questionable"].sum()
    print(f"weeks 15+: share {share:.2f} -> {'meets' if share >= 0.5 else 'misses'} the 50% rule")


if __name__ == "__main__":
    main()
