"""Touchdown-priced prop source in the shipped blend (prop_points `prop_td_markets`).

The prop source today (RB and WR) prices yards and receptions from the lines and adds the
player's lagged mean of touchdowns. With `prop_td_markets` on, the anytime-TD price (scaled per
game and book so the game's expected touchdowns match 2a + b * total, the variant that tested best
in props_td_devig_check.py) gives lambda = -ln(1 - p) rushing plus receiving TDs, the passing-TD
line is inverted by Poisson, each scored at the league's TD points, and QB and TE join the source.

Pre-registered (written 2026-12-10, before the first run; not to be changed after it):
  Rows: blend_weight.py's scored rows (all played games in the clean proj_snapshots archive, our
    latest snapshot before kickoff, each source paired as blend_weight pairs it, Sleeper present,
    Questionable or Doubtful Sleeper zeros left out), season 2026, weeks 7 to 13 (week 14 not
    final) that have prop rows from an archived pre-kickoff six-market odds snapshot under
    prop_points' freshness rule. Every row in those weeks counts, with or without a prop line.
  Arms: the shipped equal blend, mean of the sources a row has among ours, Sleeper, FFToday and
    props, with
    current    props as shipped (RB and WR, lagged touchdowns)
    primary    props with prop_td_markets on (TD-priced, QB, RB, WR and TE)
    secondary  props with prop_td_markets on, RB and WR only
  Measure: pooled RMSE per league; paired t over weeks of the per-week mean squared-error
    difference (arm minus current), against the two-sided 5% t critical value, df = weeks - 1.
  Rule: switch `prop_td_markets` on in config.toml only if the primary arm has lower pooled RMSE
    in BOTH leagues with t <= -t_critical in both. The secondary arm may ship (TD pricing, RB and
    WR only) only if the primary fails and the secondary clears the same bar. Otherwise the
    switch stays false and the test reruns after week 17. Per-position rows are reported, not
    judged. The two leagues score the same games: one test, not two.

Run from the repo root: OMP_NUM_THREADS=3 uv run python research/props_td_blend_check.py
"""

import polars as pl

import blend_weight as bw
from fantasy import store
from fantasy.config import SKILL_POSITIONS
from fantasy.sim.league_projections import SLEEPER_ZEROED_STATUSES
from fantasy.stages import prop_points as pp

SEASON = 2026
WEEKS = range(7, 14)
ARMS = {"current": None, "primary": SKILL_POSITIONS, "secondary": ("RB", "WR")}
KEEP = (*bw.KEY, "position", "actual", "ours", "sleeper", "status")
pl.Config(tbl_rows=40, tbl_cols=14, tbl_width_chars=180, float_precision=3)

shipped_props_points = bw.props_points


def td_props_points(positions: tuple[str, ...]):  # noqa: ANN201
    """bw.props_points with prop_td_markets on and `positions` (the stage's own functions)."""

    def build(league: dict, games: pl.DataFrame) -> pl.DataFrame | None:
        import json

        lines = pp.read_snapshots(td_markets=True)
        scoring = json.loads(league["scoring_settings"])
        schedule = store.read_table("nfl_schedules", "raw")
        points = store.read_table("player_points").filter(pl.col("league_id") == league["league_id"])
        stats = store.read_table("nfl_player_stats", "raw")
        people = pp.current_people(store.DATA_DIR)
        frames = []
        for season, week in games.select("season", "week").unique().iter_rows():
            week_games = schedule.filter((pl.col("season") == season) & (pl.col("week") == week))
            props = pp.map_players(pp.week_lines(lines, week_games), people)
            if props.is_empty():
                continue
            lags = pp.lagged_means(points, stats, scoring, season, week)
            fetched = props.group_by("gsis_id").agg(
                pl.col("stamp").max().dt.strftime("%Y-%m-%dT%H:%M:%S+00:00").alias("fetched_at")
            )
            implied = pp.implied_points(props, lags, scoring, positions, td_markets=True)
            frames.append(bw.tagged(league, season, week, implied.join(fetched, on="gsis_id"), "props"))
        return pl.concat(frames) if frames else None

    return build


def arm_rows(league: dict) -> tuple[pl.DataFrame, list[str]]:
    """blend_weight's blendable rows with one props column per arm and the other sources."""
    merged, others = None, []
    for arm, positions in ARMS.items():
        bw.props_points = shipped_props_points if positions is None else td_props_points(positions)
        scored, _, _, sources = bw.league_rows(league)
        others = [s for s in sources if s != "props"]
        cols = [*KEEP, *others] if merged is None else list(bw.KEY)
        part = scored.select(*cols, pl.col("props").alias(f"props_{arm}") if "props" in scored.columns else pl.lit(None, pl.Float64).alias(f"props_{arm}"))
        merged = part if merged is None else merged.join(part, on=bw.KEY, how="left")
    bw.props_points = shipped_props_points
    assert merged is not None
    rows = merged.filter(
        (pl.col("season") == SEASON)
        & pl.col("week").is_in(list(WEEKS))
        & pl.col("ours").is_not_null()
        & pl.col("sleeper").is_not_null()
        & ~(pl.col("status").is_in(list(SLEEPER_ZEROED_STATUSES)).fill_null(False) & (pl.col("sleeper") == 0))
    )
    has_props = pl.any_horizontal(pl.col(f"props_{a}").is_not_null() for a in ARMS)
    weeks = rows.filter(has_props)["week"].unique().to_list()
    return rows.filter(pl.col("week").is_in(weeks)), others


def main() -> None:
    verdicts: dict[str, list[bool]] = {"primary": [], "secondary": []}
    for league in store.read_table("leagues", "raw").iter_rows(named=True):
        name = league["name"].split()[0]
        rows, others = arm_rows(league)
        rows = rows.with_columns(
            pl.mean_horizontal("ours", "sleeper", *others, f"props_{arm}").alias(f"eq_{arm}") for arm in ARMS
        )
        print(f"\n=== {name}: {rows.height} rows, weeks {sorted(rows['week'].unique().to_list())}, other sources {others}")
        print(rows.group_by("position").agg(
            pl.len().alias("n"), *(pl.col(f"props_{a}").is_not_null().sum().alias(f"with_{a}") for a in ARMS)
        ).sort("position"))
        print(rows.group_by("week").agg(
            pl.len().alias("n"), *(pl.col(f"props_{a}").is_not_null().sum().alias(f"with_{a}") for a in ARMS)
        ).sort("week"))
        table = []
        for arm in ("primary", "secondary"):
            for pos in ["ALL", *SKILL_POSITIONS]:
                g = rows if pos == "ALL" else rows.filter(pl.col("position") == pos)
                res = bw.candidate(g, f"eq_{arm}", "eq_current")
                table.append({"arm": arm, "position": pos, **res})
                if pos == "ALL":
                    verdicts[arm].append(res["rmse_cand"] < res["rmse_eq_current"] and res["t"] <= -res["t_critical"])
        print(pl.DataFrame(table))
        # the prop source alone on rows where both versions exist, for reading the blend result
        both = rows.drop_nulls(["props_current", "props_primary"])
        print("props alone where both exist:", both.select(
            pl.len().alias("n"),
            ((pl.col("props_current") - pl.col("actual")) ** 2).mean().sqrt().alias("rmse_current"),
            ((pl.col("props_primary") - pl.col("actual")) ** 2).mean().sqrt().alias("rmse_primary"),
            (pl.col("props_current") - pl.col("actual")).mean().alias("me_current"),
            (pl.col("props_primary") - pl.col("actual")).mean().alias("me_primary"),
        ))
    primary, secondary = all(verdicts["primary"]), all(verdicts["secondary"])
    print(f"\nprimary passes in both leagues: {primary}; secondary: {secondary}")
    if primary:
        print("Verdict: ship prop_td_markets = true (TD-priced props, all four positions).")
    elif secondary:
        print("Verdict: ship the RB and WR TD swap only (the primary failed, the secondary cleared the bar).")
    else:
        print("Verdict: keep prop_td_markets = false; rerun after week 17.")


if __name__ == "__main__":
    main()
