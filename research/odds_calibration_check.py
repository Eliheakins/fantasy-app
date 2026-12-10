"""Test 10: are the 2026 season odds calibrated? (Partial until week 14 is final; report only.)

Question: do the season odds the app published as of weeks 7 to 14 (`sim_season_history`) match
what happened, and do they beat naive baselines?

Rule: report only. No ship rule; nothing in src changes on this result.

Snapshots: per league and as_of_week, (1) the last run with that as_of_week, as asked, and (2) the
last run before that week's first NFL kickoff. Runs keep the as_of_week until the week rolls over,
so the last run can already count most of week A's points (the simulation takes the current week's
realized points); the pre-kickoff run is the clean forecast. Both are printed with their run times.

(a) Expected wins. For snapshot A, the model's wins over weeks A to 14 = exp_wins (the whole
    regular season) - actual wins in weeks 1 to A-1. exp_wins cannot be split by week, so while
    week 14 is not final its outcome is replaced, for every predictor alike, by the team's chance
    of winning it in the latest as_of 14 pre-kickoff run (exp_wins - wins in weeks 1 to 13; checked
    to lie in [0, 1] and to sum to half the teams per league). That stand-in is noise shared by all
    predictors and weighs most in the short windows (A = 12, 13). Once week 14 is final the real
    result is used. Actual wins from `matchups` (tie 0.5). Baselines: 0.5 a game, and the team's
    win share in weeks 1 to A-1 a game. RMSE over the 20 teams per snapshot, and pooled over
    snapshots (the windows overlap, so the pooled numbers are not independent). Mean error is 0 by
    construction (each league's wins and each predictor sum to half its games), so it is not shown.

(b) Playoff qualification, once week 14 is final (every week-14 matchup scored and the
    `playoff_brackets` rows fixed by `sim.bracket.bracket_trust`): Brier of p_playoffs against the
    teams in Sleeper's winners bracket, and of p_bye against the round-2 teams with no feeder (the
    byes), per snapshot, against a standings-only baseline (1 for the top playoff_teams, or top 2
    for the bye, by wins then points for in weeks 1 to A-1, else 0; no divisions in either league).
    Until then it prints that the season is not final, and dry-runs the code on the provisional
    bracket without printing numbers. p_title waits for week 17.

Run from the repo root: uv run python research/odds_calibration_check.py
"""

import polars as pl

from fantasy import store
from fantasy.sim.availability import kickoffs
from fantasy.sim.bracket import bracket_trust

SEASON = 2026
pl.Config(tbl_rows=60, tbl_cols=20, tbl_width_chars=200, float_precision=3)
TEAM = ["league_id", "roster_id"]


# ---------------------------------------------------------------- data


def results() -> pl.DataFrame:
    """league_id, roster_id, week, win (1, 0.5, 0), pf for every scored week."""
    m = store.read_table("matchups", "raw")
    played = m.group_by("league_id", "week").agg((pl.col("points") > 0).all().alias("ok")).filter("ok")
    m = m.join(played, on=["league_id", "week"], how="semi")
    pair = m.join(m, on=["league_id", "week", "matchup_id"], suffix="_o").filter(pl.col("roster_id") != pl.col("roster_id_o"))
    return pair.select(
        *TEAM, "week", pl.col("points").alias("pf"),
        pl.when(pl.col("points") > pl.col("points_o")).then(1.0)
        .when(pl.col("points") < pl.col("points_o")).then(0.0).otherwise(0.5).alias("win"),
    )


def snapshots(history: pl.DataFrame) -> dict[str, pl.DataFrame]:
    """'last' and 'pre_kickoff' runs per league and as_of_week (one row per team)."""
    schedules = store.read_table("nfl_schedules", "raw")
    first_kick = pl.DataFrame(
        [{"as_of_week": w, "first_kick": min(kickoffs(schedules, SEASON, w, warn=False).values())}
         for w in history["as_of_week"].unique().to_list()],
        schema={"as_of_week": pl.Int64, "first_kick": pl.Datetime("us", "UTC")},
    )
    h = history.with_columns(pl.col("run_at").str.to_datetime(time_zone="UTC", time_unit="us").alias("_at")).join(first_kick, on="as_of_week")

    def pick(frame: pl.DataFrame) -> pl.DataFrame:
        runs = frame.group_by("league_id", "as_of_week").agg(pl.col("_at").max())
        return frame.join(runs, on=["league_id", "as_of_week", "_at"])

    return {"last": pick(h), "pre_kickoff": pick(h.filter(pl.col("_at") < pl.col("first_kick")))}


# ---------------------------------------------------------------- (a) expected wins


def to_date(res: pl.DataFrame, before: int) -> pl.DataFrame:
    return res.filter(pl.col("week") < before).group_by(TEAM).agg(
        pl.col("win").sum().alias("w_before"), pl.len().alias("g_before"), pl.col("pf").sum().alias("pf_before")
    )


def week_chances(snap: pl.DataFrame, res: pl.DataFrame, last_reg: int) -> pl.DataFrame:
    """TEAM + p_open: expected wins over regular-season weeks not yet final, from the latest
    snapshot of the first open week (exp_wins - wins to date)."""
    final_weeks = set(res["week"].unique().to_list())
    open_weeks = [w for w in range(1, last_reg + 1) if w not in final_weeks]
    if not open_weeks:
        return snap.select(TEAM).unique().with_columns(p_open=pl.lit(0.0))
    assert open_weeks == [last_reg], f"more than the last regular-season week open: {open_weeks}"
    latest = snap.filter(pl.col("as_of_week") == last_reg)
    p = latest.join(to_date(res, last_reg), on=TEAM).select(*TEAM, (pl.col("exp_wins") - pl.col("w_before")).alias("p_open"))
    assert p["p_open"].is_between(-1e-9, 1 + 1e-9).all(), p
    sums = p.group_by("league_id").agg(pl.col("p_open").sum(), pl.len())
    assert ((sums["p_open"] - sums["len"] / 2).abs() < 0.01).all(), sums
    return p


def expected_wins(snap: pl.DataFrame, res: pl.DataFrame, last_reg: int, p_open: pl.DataFrame) -> pl.DataFrame:
    """Per snapshot and team, wins over weeks A to last_reg: `actual` (played weeks, plus p_open for
    the open week as a stand-in outcome shared by every predictor), `model`, `coin`, `win_pct`."""
    last_final = min(int(res["week"].max()), last_reg)
    n_open = last_reg - last_final
    rows = []
    for (a,), s in snap.filter(pl.col("as_of_week") <= last_final).group_by("as_of_week"):
        actual = res.filter(pl.col("week").is_between(a, last_final)).group_by(TEAM).agg(
            pl.col("win").sum().alias("actual"), pl.len().alias("games")
        )
        rows.append(
            s.join(to_date(res, a), on=TEAM).join(p_open, on=TEAM).join(actual, on=TEAM)
            .select(
                "league_id", "roster_id", "as_of_week", (pl.col("games") + n_open).alias("games"),
                (pl.col("actual") + pl.col("p_open")).alias("actual"),
                (pl.col("exp_wins") - pl.col("w_before")).alias("model"),
                (0.5 * (pl.col("games") + n_open)).alias("coin"),
                (pl.col("w_before") / pl.col("g_before") * (pl.col("games") + n_open)).alias("win_pct"),
            )
        )
    return pl.concat(rows)


def error_table(d: pl.DataFrame) -> pl.DataFrame:
    stats = []
    for col in ("model", "coin", "win_pct"):
        e = pl.col(col) - pl.col("actual")
        stats.append((e ** 2).mean().sqrt().alias(f"rmse_{col}"))  # mean error is 0 by construction (each league's wins sum to half its games)
    by = d.group_by("as_of_week").agg(pl.len().alias("n"), pl.col("games").first(), *stats).sort("as_of_week")
    pooled = d.select(pl.lit(None, pl.Int64).alias("as_of_week"), pl.len().alias("n"), pl.lit(None, pl.Int64).alias("games"), *stats)
    return pl.concat([by, pooled], how="vertical_relaxed")


# ---------------------------------------------------------------- (b) playoff qualification


def bracket_outcome(bracket: pl.DataFrame) -> pl.DataFrame:
    """league_id, roster_id, made (in the winners bracket), bye (round 2 with no feeder match)."""
    w = bracket.filter(pl.col("bracket") == "winners")
    teams = pl.concat([
        w.select("league_id", "r", pl.col(f"{s}").alias("roster_id"), pl.col(f"{s}_from_m").alias("from_m"))
        for s in ("t1", "t2")
    ]).drop_nulls("roster_id")
    made = teams.filter(pl.col("from_m").is_null() & pl.col("r").is_in([1, 2])).select("league_id", "roster_id").unique()
    bye = teams.filter(pl.col("from_m").is_null() & (pl.col("r") == 2)).select("league_id", "roster_id").unique()
    return made.with_columns(made=pl.lit(1.0)).join(bye.with_columns(bye=pl.lit(1.0)), on=TEAM, how="left").with_columns(pl.col("bye").fill_null(0.0))


def playoff_brier(snap: pl.DataFrame, res: pl.DataFrame, bracket: pl.DataFrame, leagues: pl.DataFrame) -> pl.DataFrame:
    out = bracket_outcome(bracket)
    sizes = dict(zip(leagues["league_id"], leagues["playoff_teams"], strict=True))
    rows = []
    for (a,), s in snap.group_by("as_of_week"):
        d = (
            s.join(to_date(res, a), on=TEAM, how="left")
            .join(out, on=TEAM, how="left")
            .with_columns(pl.col("made", "bye").fill_null(0.0), pl.col("w_before", "pf_before").fill_null(0.0))
            .with_columns(pl.struct("w_before", "pf_before").rank("ordinal", descending=True).over("league_id").alias("rank"))
            .with_columns(
                (pl.col("rank") <= pl.col("league_id").replace_strict(sizes)).cast(pl.Float64).alias("base_made"),
                (pl.col("rank") <= 2).cast(pl.Float64).alias("base_bye"),
            )
        )
        rows.append(d.select(
            pl.lit(a).alias("as_of_week"), pl.len().alias("n"),
            ((pl.col("p_playoffs") - pl.col("made")) ** 2).mean().alias("brier_playoffs"),
            ((pl.col("base_made") - pl.col("made")) ** 2).mean().alias("brier_standings"),
            ((pl.col("p_bye") - pl.col("bye")) ** 2).mean().alias("brier_bye"),
            ((pl.col("base_bye") - pl.col("bye")) ** 2).mean().alias("brier_bye_standings"),
        ))
    return pl.concat(rows).sort("as_of_week")


def season_final(res: pl.DataFrame, bracket: pl.DataFrame, leagues: pl.DataFrame) -> tuple[bool, str]:
    reasons = []
    for lg in leagues.iter_rows(named=True):
        start = int(lg["playoff_week_start"])
        last_reg = start - 1
        if res.filter((pl.col("league_id") == lg["league_id"]) & (pl.col("week") == last_reg)).is_empty():
            reasons.append(f"{lg['name'].strip()}: week {last_reg} matchups not scored")
        fetched = bracket.filter(pl.col("league_id") == lg["league_id"])["fetched_week"]
        trust = bracket_trust(int(fetched.min()) if fetched.len() else None, start)
        if trust != "fixed":
            reasons.append(f"{lg['name'].strip()}: playoff bracket {trust} (fetched week {fetched.min()}, playoffs start week {start})")
    return not reasons, "; ".join(reasons)


def self_check() -> None:
    """Bracket outcome on a 6-team bracket: seeds 3 to 6 in round 1, seeds 1 and 2 waiting in round 2."""
    b = pl.DataFrame({
        "league_id": ["x"] * 4, "bracket": ["winners"] * 4, "r": [1, 1, 2, 2],
        "t1": [3, 4, 1, 2], "t2": [6, 5, None, None], "t1_from_m": [None, None, None, None], "t2_from_m": [None, None, 1, 2],
    }, schema_overrides={"t2": pl.Int64, "t1_from_m": pl.Int64, "t2_from_m": pl.Int64})
    out = bracket_outcome(b).sort("roster_id")
    assert out["roster_id"].to_list() == [1, 2, 3, 4, 5, 6] and out["bye"].to_list() == [1, 1, 0, 0, 0, 0], out
    print("self-check passed: 6-team bracket gives 6 qualifiers, byes for the two round-2 teams")


def main() -> None:
    self_check()
    history = store.read_table("sim_season_history", "archive")
    leagues = store.read_table("leagues", "raw")
    names = dict(zip(leagues["league_id"], [n.split()[0] for n in leagues["name"]], strict=True))
    last_reg = int(leagues["playoff_week_start"].min()) - 1
    assert leagues["playoff_week_start"].n_unique() == 1
    res = results()
    print(f"scored weeks: {sorted(res['week'].unique().to_list())}; regular season ends week {last_reg}")
    snaps = snapshots(history)
    p_open = week_chances(snaps["pre_kickoff"], res, last_reg)
    for kind, snap in snaps.items():
        runs = snap.group_by("league_id", "as_of_week").agg(pl.col("run_at").first(), pl.col("first_kick").first()).sort("league_id", "as_of_week")
        print(f"\n=== {kind} run per as_of_week ===")
        print(runs.with_columns(pl.col("league_id").replace_strict(names)))
        d = expected_wins(snap, res, last_reg, p_open)
        print(f"(a) wins in weeks as_of to {last_reg}: model vs 0.5 a game vs win share to date "
              "(RMSE; last row pooled):")
        print(error_table(d))
        for lid, g in d.group_by("league_id"):
            print(f"  {names[lid[0]]}: rmse model {((g['model'] - g['actual']) ** 2).mean() ** 0.5:.3f}, "
                  f"coin {((g['coin'] - g['actual']) ** 2).mean() ** 0.5:.3f}, win share {((g['win_pct'] - g['actual']) ** 2).mean() ** 0.5:.3f} (n {g.height})")
    bracket = store.read_table("playoff_brackets", "raw")
    final, why = season_final(res, bracket, leagues)
    print("\n(b) playoff qualification:")
    if not final:
        playoff_brier(snaps["pre_kickoff"], res, bracket, leagues)  # dry run: the code path works
        print(f"  NOT FINAL: {why}. Rerun after week {last_reg} is final and Sleeper has fixed the bracket.")
        return
    for kind, snap in snaps.items():
        print(f"  {kind} runs:")
        print(playoff_brier(snap, res, bracket, leagues))



if __name__ == "__main__":
    main()
