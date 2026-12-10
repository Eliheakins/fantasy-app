"""Test 4: are Sleeper's K and DEF projections, or an even blend with ours, better than ours?

Question. On 2026 weeks 8 to 13 (clean scored K/DEF weeks; week 14 is not final), using only
projections saved before each team's kickoff (the latest pre-kickoff snapshot of each source):
  (a) RMSE of our K projection against Sleeper's, and the same for DEF, on the same unit-weeks;
  (b) the equal-weight mean of ours and Sleeper's against ours alone;
  (c) the planned retest of `def_projection_check.py` (2026-11-06 entry): its `components` and
      `drift` arms against `current` on 2026 weeks 9 to 13, under that script's own rule
      (RMSE at least 0.5% below current, weekly t <= -2, calibration not worse by 0.05).

Ship rule (written before the run; the 0.5% bar of the 2026-11-06 DEF test): the blend (or
Sleeper alone) replaces ours for K or DEF only if its pooled RMSE is at least 0.5% lower AND the
paired per-week t <= -t_critical (df = weeks - 1; 2.571 for 6 weeks) in both leagues. The two
leagues share the games: one test, both reported.

"Ours". `streaming_snapshots` stores what `streaming` shipped, which is already
0.5 * model + 0.5 * Sleeper (`sim.blend.blend`, since 2026-10-23) wherever Sleeper had the unit.
The pure model is backed out as 2 * shipped - sleeper_used, where sleeper_used is the Sleeper line
`streaming` read in the same run: the latest Sleeper fetch for that week at or before the
snapshot's fetched_at, scored under the league (as `sleeper_projections.scored_latest` does).
The pure model is "ours" for the rule; the shipped value is reported alongside.

Sleeper's stat lines are scored with `scoring.score_stats`, as `sleeper_projections` does for
`proj_sleeper` (DEF lines carry Sleeper's points- and yards-allowed bucket flags, which are the
league's own keys). A line with no `gp` (ADP only) counts as no projection. Actual points:
`defense_points` (DEF) and `player_points` (K), the tables `streaming` fits and reports on.

Run from the repo root: uv run python research/kdef_sleeper_check.py
"""

import json
from pathlib import Path

import numpy as np
import polars as pl
from scipy import stats as sps

from fantasy import store
from fantasy.scoring import score_stats
from fantasy.sim.availability import kickoffs
from fantasy.stages import streaming
from fantasy.teams import TEAM_MAP

SEASON = 2026
WEEKS = range(8, 14)  # clean scored K/DEF weeks
RETEST_WEEKS = range(9, 14)
MARGIN = 0.995
SCRATCH = Path("research/scratch")
CACHE = SCRATCH / "kdef_sleeper_scored.parquet"
UNIT_WEEK = ["league_id", "kind", "unit", "week"]


def _at(col: str) -> pl.Expr:
    return pl.col(col).str.to_datetime(time_zone="UTC", time_unit="us")


def kickoff_frame() -> pl.DataFrame:
    sched = store.read_table("nfl_schedules", "raw")
    rows = [
        {"week": w, "team": t, "kickoff": k}
        for w in WEEKS
        for t, k in kickoffs(sched, SEASON, w, warn=False).items()
    ]
    return pl.DataFrame(rows).with_columns(pl.col("kickoff").dt.convert_time_zone("UTC"))


def sleeper_scored(leagues: pl.DataFrame, k_units: pl.DataFrame) -> pl.DataFrame:
    """Every Sleeper K/DEF line for WEEKS, scored per league: league_id, kind, unit, week,
    fetched_at, sleeper. Cached in research/scratch."""
    if CACHE.exists():
        return pl.read_parquet(CACHE)
    raw = store.read_table("sleeper_proj_snapshots", "archive").filter(
        pl.col("week").is_in(list(WEEKS))
    )
    id_map = store.read_table("id_map").select("sleeper_id", "gsis_id")
    defs = raw.filter(pl.col("sleeper_id").str.contains(r"^[A-Z]{2,3}$")).select(
        "week", "fetched_at", "stats", kind=pl.lit("DEF"),
        unit=pl.col("sleeper_id").replace_strict(TEAM_MAP, default=pl.col("sleeper_id")),
    )  # fmt: skip
    ks = (
        raw.join(id_map, on="sleeper_id")
        .join(k_units, left_on="gsis_id", right_on="unit")
        .select("week", "fetched_at", "stats", kind=pl.lit("K"), unit="gsis_id")
    )
    lines = pl.concat([defs, ks])
    parsed = [json.loads(s) for s in lines["stats"]]
    out = []
    for lg in leagues.iter_rows(named=True):
        scoring = json.loads(lg["scoring_settings"])
        pts = [score_stats(p, scoring) if "gp" in p else None for p in parsed]
        out.append(
            lines.drop("stats").with_columns(
                league_id=pl.lit(lg["league_id"]), sleeper=pl.Series(pts, dtype=pl.Float64)
            )
        )
    frame = pl.concat(out)
    SCRATCH.mkdir(parents=True, exist_ok=True)
    frame.write_parquet(CACHE)
    return frame


def def_bucket_check(leagues: pl.DataFrame) -> None:
    """How often Sleeper's bucket flags differ from the streaming.py tier of its projected
    pts_allow / yds_allow (rounded), per league: scoring by flags vs by tiers."""
    raw = store.read_table("sleeper_proj_snapshots", "archive").filter(
        pl.col("week").is_in(list(WEEKS)) & pl.col("sleeper_id").str.contains(r"^[A-Z]{2,3}$")
    )
    parsed = [p for p in (json.loads(s) for s in raw["stats"]) if "gp" in p]
    for lg in leagues.iter_rows(named=True):
        scoring = json.loads(lg["scoring_settings"])
        diff = []
        for prefix, field in (("pts_allow", "pts_allow"), ("yds_allow", "yds_allow")):
            terms = streaming.tier_terms(scoring, prefix)
            if not terms:
                continue
            for p in parsed:
                flags = sum(v * scoring.get(k, 0.0) for k, v in p.items() if k.startswith(prefix + "_"))
                v = round(p.get(field, 0.0))
                tier = next((w for lo, hi, w in terms if lo <= v <= hi), 0.0)
                diff.append(flags - tier)
        d = np.array(diff)
        print(f"  {lg['league_key']}: DEF bucket flags vs streaming tiers on Sleeper's own "
              f"pts/yds allowed: {np.mean(d != 0):.1%} of terms differ, mean diff {d.mean():+.3f}")


def pick_latest(frame: pl.DataFrame, kick: pl.DataFrame, at: str) -> pl.DataFrame:
    """Per unit-week the latest row fetched before the team's kickoff."""
    return (
        frame.with_columns(_t=_at(at))
        .join(kick, on=["team", "week"])
        .filter(pl.col("_t") < pl.col("kickoff"))
        .sort("_t")
        .unique(UNIT_WEEK, keep="last")
        .drop("_t")
    )


def build_rows(leagues: pl.DataFrame) -> pl.DataFrame:
    ours = store.read_table("streaming_snapshots", "archive").filter(
        pl.col("week").is_in(list(WEEKS))
    )
    k_units = ours.filter(pl.col("kind") == "K").select("unit").unique()
    sleeper = sleeper_scored(leagues, k_units)
    kick = kickoff_frame()
    unit_team = ours.select(UNIT_WEEK + ["team"]).unique(UNIT_WEEK)
    picked = pick_latest(ours, kick, "fetched_at").select(
        *UNIT_WEEK, "team", "kickoff", shipped="projection", ours_at="fetched_at"
    )
    # the Sleeper line `streaming` blended in: latest Sleeper fetch for the week at or before
    # our snapshot (absent row = Sleeper did not have the unit then, so shipped = model)
    fetches = sleeper.select("week", "fetched_at").unique().with_columns(_s=_at("fetched_at"))
    used_fetch = (
        picked.select("week", "ours_at").unique().with_columns(_o=_at("ours_at"))
        .join(fetches, on="week")
        .filter(pl.col("_s") <= pl.col("_o"))
        .sort("_s")
        .unique(["week", "ours_at"], keep="last")
        .select("week", "ours_at", used_at="fetched_at", gap_min=(pl.col("_o") - pl.col("_s")).dt.total_minutes())
    )  # fmt: skip
    used = sleeper.select(*UNIT_WEEK, used_at="fetched_at", sleeper_used="sleeper").filter(
        pl.col("sleeper_used").is_not_null()
    )
    picked = (
        picked.join(used_fetch, on=["week", "ours_at"], how="left")
        .join(used, on=[*UNIT_WEEK, "used_at"], how="left")
        .with_columns(
            model=pl.when(pl.col("sleeper_used").is_not_null())
            .then(2 * pl.col("shipped") - pl.col("sleeper_used"))
            .otherwise(pl.col("shipped"))
        )
    )
    theirs = pick_latest(
        sleeper.filter(pl.col("sleeper").is_not_null()).join(unit_team, on=UNIT_WEEK),
        kick, "fetched_at",
    ).select(*UNIT_WEEK, "sleeper", sleeper_at="fetched_at")  # fmt: skip
    d_act = store.read_table("defense_points").filter(pl.col("season") == SEASON).select(
        "league_id", kind=pl.lit("DEF"), unit="team", week="week", actual="points"
    )
    k_act = store.read_table("player_points").filter(
        (pl.col("season") == SEASON) & (pl.col("position") == "K") & (pl.col("season_type") == "REG")
    ).select("league_id", kind=pl.lit("K"), unit="gsis_id", week="week", actual="points")
    actual = pl.concat([d_act, k_act]).group_by(UNIT_WEEK).agg(pl.col("actual").sum())
    rows = picked.join(actual, on=UNIT_WEEK)
    n_ours = rows.height
    rows = rows.join(theirs, on=UNIT_WEEK)
    print(f"scored unit-weeks with our pre-kickoff snapshot: {n_ours}; with Sleeper too: {rows.height}")
    print("  without a Sleeper pre-kickoff line:",
          picked.join(actual, on=UNIT_WEEK).join(theirs, on=UNIT_WEEK, how="anti")
          .group_by("league_id", "kind").len().sort("league_id", "kind").rows())
    print(f"  our snapshot -> Sleeper fetch it blended: gap minutes median "
          f"{rows['gap_min'].median()}, max {rows['gap_min'].max()}; rows with no Sleeper "
          f"line at that fetch (shipped = model): {rows['sleeper_used'].is_null().sum()}")
    age = rows.select((pl.col("kickoff") - _at("ours_at")).dt.total_minutes() / 60).to_series()
    sage = rows.select((pl.col("kickoff") - _at("sleeper_at")).dt.total_minutes() / 60).to_series()
    print(f"  snapshot age at kickoff, hours (median): ours {age.median():.1f}, Sleeper {sage.median():.1f}")
    return rows.with_columns(blend=(pl.col("model") + pl.col("sleeper")) / 2,
                             blend_shipped=(pl.col("shipped") + pl.col("sleeper")) / 2)


def week_t(rows: pl.DataFrame, a: str, b: str) -> tuple[float, int]:
    per = (
        rows.with_columns(d=(pl.col("actual") - pl.col(a)) ** 2 - (pl.col("actual") - pl.col(b)) ** 2)
        .group_by("week").agg(pl.col("d").mean())["d"].to_numpy()
    )
    return float(per.mean() / (per.std(ddof=1) / np.sqrt(per.size))), per.size


def rmse(rows: pl.DataFrame, col: str) -> float:
    return float(np.sqrt(((rows["actual"] - rows[col]) ** 2).mean()))


def report(rows: pl.DataFrame, leagues: pl.DataFrame) -> None:
    keys = dict(leagues.select("league_id", "league_key").iter_rows())
    for kind in ("K", "DEF"):
        verdict = {"sleeper": [], "blend": []}
        print(f"\n=== {kind}")
        for lid, key in keys.items():
            r = rows.filter((pl.col("league_id") == lid) & (pl.col("kind") == kind))
            base = rmse(r, "model")
            n_weeks = r["week"].n_unique()
            t_crit = float(sps.t.ppf(0.975, n_weeks - 1))
            print(f"  {key}: n {r.height} unit-weeks over {n_weeks} weeks (t_crit {t_crit:.3f}); "
                  f"bias (actual - pred): model {(r['actual'] - r['model']).mean():+.2f}, "
                  f"Sleeper {(r['actual'] - r['sleeper']).mean():+.2f}")
            for col in ("model", "sleeper", "blend", "shipped", "blend_shipped"):
                val = rmse(r, col)
                t = week_t(r, col, "model")[0] if col != "model" else 0.0
                ok = val <= MARGIN * base and t <= -t_crit
                if col in verdict:
                    verdict[col].append(ok)
                print(f"    {col:14} RMSE {val:.3f} ({100 * (val / base - 1):+.2f}% vs model)"
                      f"  t {t:+.2f}{'  PASS' if ok and col in verdict else ''}")
            t_bs, _ = week_t(r, "blend", "sleeper")
            print(f"    blend vs Sleeper: {100 * (rmse(r, 'blend') / rmse(r, 'sleeper') - 1):+.2f}%, t {t_bs:+.2f}"
                  f"; Sleeper vs shipped: {100 * (rmse(r, 'sleeper') / rmse(r, 'shipped') - 1):+.2f}%,"
                  f" t {week_t(r, 'sleeper', 'shipped')[0]:+.2f}")
        for arm, oks in verdict.items():
            print(f"  verdict {kind} {arm} replaces model: {'YES' if all(oks) else 'no'} {oks}")


def retest(rows: pl.DataFrame, leagues: pl.DataFrame) -> None:
    """(c) def_projection_check.py's components and drift arms on 2026 weeks 9 to 13 only. Also
    checks the back-out: the backed-out model should track that script's walk-forward `current`
    (the same ridge, refit on the final data with closing lines) far closer than Sleeper does."""
    import def_projection_check as dpc

    dpc.scored = lambda rows: rows.filter(
        (pl.col("season") == SEASON) & pl.col("week").is_in(list(RETEST_WEEKS))
    ).sort("season", "week", "unit")
    print(f"\n=== (c) def_projection_check retest, {SEASON} weeks {RETEST_WEEKS.start} to "
          f"{RETEST_WEEKS.stop - 1}, its rule (0.5%, t <= {dpc.T_MAX}, calibration slack {dpc.CAL_SLACK})")
    data = dpc.load_leagues()
    for league, lrows in data.items():
        print(f"  {league}: {dpc.scored(lrows).height} DEF games")
    arms = {a: dpc.ARMS[a] for a in ("current", "components", "drift")}
    res = dpc.run_arms(data, arms)
    for arm in ("components", "drift"):
        print(f"  {arm} passes in both leagues: {all(res[lg][arm]['pass'] for lg in res)}")
    ids = dict(leagues.select("league_key", "league_id").iter_rows())
    for league, r in data.items():
        wf = dpc.scored(r).select("unit", "week", wf=pl.Series(res[league]["current"]["pred"]))
        j = rows.filter((pl.col("kind") == "DEF") & (pl.col("league_id") == ids[league])).join(
            wf, on=["unit", "week"]
        )
        c = np.corrcoef(j[["wf", "model", "sleeper"]].to_numpy().T)
        print(f"  back-out check {league} (n {j.height}): corr(walk-forward current, backed-out "
              f"model) {c[0, 1]:.3f}, with Sleeper {c[0, 2]:.3f}; mean |diff| to model "
              f"{(j['wf'] - j['model']).abs().mean():.2f}")


def self_check() -> None:
    rows = pl.DataFrame({"week": [1, 1, 2, 2, 3, 3], "actual": [1.0, 2, 3, 4, 5, 6],
                         "a": [1.0, 2, 3, 4, 5, 6], "b": [2.0, 3, 4, 5, 6, 8]})
    assert rmse(rows, "a") == 0.0
    t, n = week_t(rows, "a", "b")
    assert n == 3 and t < 0


def main() -> None:
    self_check()
    leagues = store.read_table("leagues", "raw")
    def_bucket_check(leagues)
    rows = build_rows(leagues)
    report(rows, leagues)
    retest(rows, leagues)


if __name__ == "__main__":
    main()
