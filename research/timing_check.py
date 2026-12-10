"""Timing of information: what each refresh slot adds, and whether projection drift predicts the miss.

Question. Our projection is saved at up to eight refresh slots a week (Tue 06, Wed 06, Thu 06,
Thu 16, Fri 06, Fri 18, Sat 06, Sun 08 ET), each only before the player's kickoff.
(a) On player-games with a snapshot at every slot before their kickoff, RMSE of our learned
    projection and of the shipped blend (equal-weight mean of ours, Sleeper, FFToday and props,
    each source as of that slot: the latest fetch at most TOLERANCE after our snapshot and before
    kickoff; props rebuilt from the odds snapshots taken by then) at each slot, and each step's
    change with a paired per-week t. The Thu 16 step is reported separately for Thursday-night
    games and for Sunday/Monday games.
(b) Drift: Sleeper's change from its value as of our first pre-kickoff snapshot of the week to the
    value the final blend used (and our own change over the same window). Fit residual = k * drift
    (final blend residual, actual - blend) leave one week out; candidate = blend + k * drift.

Pre-registered rules.
(a) A slot "earns its run" if its step lowers the blend's RMSE in both leagues (operations
    decision, no ship). Our own RMSE is reported alongside.
(b) A drift term ships only if leave-one-week-out pooled RMSE falls with paired per-week
    t <= -t_critical (df = weeks - 1) in both leagues.

Rows, actuals, status and the final blend come from blend_weight.league_rows (clean 2026 weeks;
Sleeper rows only when fetched before kickoff). Week 14 is not final and drops out there.

Run from the repo root: uv run python research/timing_check.py
"""

import contextlib
import io
import json

import numpy as np
import polars as pl

import blend_weight as bw
from fantasy import store
from fantasy._scorecard import KEY, _at, _kickoff_frame, _sleeper_points
from fantasy.config import load_config
from fantasy.sim.calibration import calibrated
from fantasy.sim.league_projections import SLEEPER_ZEROED_STATUSES
from fantasy.stages import prop_points as pp

EASTERN = "America/New_York"
# label, hours after Tuesday 00:00 ET
SLOTS = [("Tue 06", 6), ("Wed 06", 30), ("Thu 06", 54), ("Thu 16", 64),
         ("Fri 06", 78), ("Fri 18", 90), ("Sat 06", 102), ("Sun 08", 128)]
SLOT_WINDOW_H = 1.0  # a snapshot within this many hours of a slot's time belongs to that slot
TOLERANCE = pl.duration(minutes=60)  # sources fetched in the same refresh run as our snapshot
WEEKS = range(7, 14)  # clean scored weeks; 14 is not final
pl.Config(tbl_rows=40, tbl_cols=14, tbl_width_chars=200, float_precision=3)


def week_hour(col: pl.Expr) -> pl.Expr:
    """Hours since Tuesday 00:00 ET of the NFL week (Tuesday 0 ... Monday 6)."""
    et = col.dt.convert_time_zone(EASTERN)
    day = (et.dt.weekday().cast(pl.Int32) + 5) % 7  # Int8 would overflow past Sunday 08
    return day * 24 + et.dt.hour().cast(pl.Int32) + et.dt.minute() / 60


def slot_of(wh: pl.Expr) -> pl.Expr:
    expr = pl.lit(None, pl.String)
    for label, hour in reversed(SLOTS):
        expr = pl.when((wh - hour).abs() <= SLOT_WINDOW_H).then(pl.lit(label)).otherwise(expr)
    return expr


def asof(base: pl.DataFrame, src: pl.DataFrame, col: str) -> pl.DataFrame:
    """base: KEY, _t, kickoff. Adds `col` from the latest `src` row (KEY, fetched_at, col)
    fetched at or before _t and before kickoff."""
    keys = [pl.col("season").cast(pl.Int64), pl.col("week").cast(pl.Int64)]
    s = (
        src.with_columns(*keys, _at=_at())
        .join(base.select(*KEY, "kickoff").unique(), on=KEY)
        .filter(pl.col("_at") < pl.col("kickoff"))
        .select(*KEY, "_at", col)
        .sort("_at")
    )
    return base.sort("_t").join_asof(s, left_on="_t", right_on="_at", by=KEY, strategy="backward").drop("_at")


def props_by_cutoff(league: dict, weeks: list[int]) -> pl.DataFrame:
    """Prop-implied points as the prop_points stage would have computed them right after each odds
    snapshot (lines up to that stamp only), tagged fetched_at = the stamp."""
    lines = pp.read_snapshots()
    scoring = json.loads(league["scoring_settings"])
    schedule = store.read_table("nfl_schedules", "raw")
    points = store.read_table("player_points").filter(pl.col("league_id") == league["league_id"])
    stats = store.read_table("nfl_player_stats", "raw")
    people = pp.current_people(store.DATA_DIR)
    season = int(league["season"])
    frames = []
    for week in weeks:
        week_games = schedule.filter((pl.col("season") == season) & (pl.col("week") == week))
        lags = pp.lagged_means(points, stats, scoring, season, week)
        for stamp in lines["stamp"].unique().sort().to_list():
            with contextlib.redirect_stdout(io.StringIO()):  # week_lines prints a line per call
                props = pp.map_players(pp.week_lines(lines.filter(pl.col("stamp") <= stamp), week_games), people)
            if props.is_empty():
                continue
            implied = pp.implied_points(props, lags, scoring, load_config().prop_positions).with_columns(
                fetched_at=pl.lit(stamp.strftime("%Y-%m-%dT%H:%M:%S+00:00"))
            )
            frames.append(bw.tagged(league, season, week, implied, "props"))
    return pl.concat(frames).unique([*KEY, "fetched_at"])


def panel(league: dict, scored: pl.DataFrame) -> tuple[pl.DataFrame, pl.DataFrame]:
    """Every pre-kickoff snapshot of ours for the scored rows with each source as of that
    snapshot (all snapshots), and the slotted, complete, blendable-at-every-slot subset."""
    lid = league["league_id"]
    kick = _kickoff_frame(scored.select(*KEY, "team"), store.read_table("nfl_schedules", "raw"))
    window = scored.select(*KEY, "team", "position", "actual", "status").join(kick, on=["season", "week", "team"])
    snaps = store.read_table("proj_snapshots", "archive").filter(pl.col("league_id") == lid)
    ours = (
        calibrated(snaps.join(window, on=KEY).rename({"learned": "projection"}))
        .rename({"projection": "ours"})
        .with_columns(_t0=_at())
        .filter(pl.col("_t0") < pl.col("kickoff"))
        .with_columns(_t=pl.col("_t0") + TOLERANCE, slot=slot_of(week_hour(pl.col("_t0"))))
        .select(*KEY, "position", "actual", "status", "kickoff", "_t0", "_t", "slot", "ours")
    )
    id_map = store.read_table("id_map").select("sleeper_id", "gsis_id")
    sleeper = _sleeper_points(store.read_table("sleeper_proj_snapshots", "archive"), league, id_map, scored)
    sources = {"sleeper": sleeper, **bw.outside_points(league, scored),
               "props": props_by_cutoff(league, sorted(scored["week"].unique().to_list()))}
    for col, src in sources.items():
        ours = asof(ours, src, col)
    ours = ours.with_columns(
        blend=pl.mean_horizontal("ours", *sources),
        blendable=pl.col("sleeper").is_not_null()
        & ~(pl.col("status").is_in(list(SLEEPER_ZEROED_STATUSES)).fill_null(False) & (pl.col("sleeper") == 0)),
    ).with_columns(
        # as blend_weight's filter: a null status with a Sleeper 0 evaluates to null and drops out
        pl.col("blendable").fill_null(False)
    )
    kick_h = week_hour(pl.col("kickoff"))
    expected = pl.sum_horizontal([(pl.lit(h) < kick_h).cast(pl.Int32) for _, h in SLOTS])
    slotted = (
        ours.drop_nulls("slot")
        .sort("_t0")
        .unique([*KEY, "slot"], keep="last")
        .with_columns(
            expected=expected,
            group=pl.when(expected == len(SLOTS)).then(pl.lit("sun"))
            .when((kick_h > 64) & (kick_h < 72)).then(pl.lit("thu_night"))  # Thursday after Thu 16
            .otherwise(pl.lit("other")),
        )
        .filter(
            (pl.len().over(KEY) == pl.col("expected")) & pl.col("blendable").all().over(KEY)
        )
    )
    return ours, slotted


def step(slotted: pl.DataFrame, group: str, prev: str, cur: str) -> dict:
    """Paired per-week change from slot `prev` to `cur` for ours and the blend (negative: better)."""
    g = slotted.filter(pl.col("group") == group)
    a = g.filter(pl.col("slot") == prev).select(*KEY, "actual", p_ours="ours", p_blend="blend")
    b = g.filter(pl.col("slot") == cur).select(*KEY, c_ours="ours", c_blend="blend")
    d = a.join(b, on=KEY).with_columns(ours=pl.lit(0.0), sleeper=pl.lit(0.0))  # candidate() needs both
    if d.is_empty():
        return {"step": f"{prev} -> {cur}", "n": 0}
    o, m = bw.candidate(d, "c_ours", "p_ours"), bw.candidate(d, "c_blend", "p_blend")
    return {
        "step": f"{prev} -> {cur}", "n": o["n"], "weeks": o["weeks"],
        "d_rmse_ours": round(o["rmse_cand"] - o["rmse_p_ours"], 3), "t_ours": o["t"],
        "d_rmse_blend": round(m["rmse_cand"] - m["rmse_p_blend"], 3), "t_blend": m["t"],
        "blend_weeks_better": m["weeks_better"], "t_critical": m["t_critical"],
    }


def slot_table(slotted: pl.DataFrame, group: str) -> pl.DataFrame:
    g = slotted.filter(pl.col("group") == group)
    order = {label: i for i, (label, _) in enumerate(SLOTS)}
    return (
        g.group_by("slot")
        .agg(
            pl.len().alias("n"),
            ((pl.col("ours") - pl.col("actual")) ** 2).mean().sqrt().alias("rmse_ours"),
            ((pl.col("blend") - pl.col("actual")) ** 2).mean().sqrt().alias("rmse_blend"),
            pl.col("props").is_not_null().sum().alias("with_props"),
            pl.col("week").unique().sort().alias("weeks"),
        )
        .sort(pl.col("slot").replace_strict(order))
    )


def fit_k(drift: np.ndarray, resid: np.ndarray) -> float:
    denom = float(drift @ drift)
    return float(drift @ resid / denom) if denom > 0 else 0.0


def drift_rows(league: dict, scored: pl.DataFrame, ours: pl.DataFrame) -> pl.DataFrame:
    """Blendable final rows (as blend_weight scores them) with eq_all, resid and the drifts."""
    final = scored.filter(
        pl.col("ours").is_not_null() & pl.col("sleeper").is_not_null()
        & ~(pl.col("status").is_in(list(SLEEPER_ZEROED_STATUSES)).fill_null(False) & (pl.col("sleeper") == 0))
    )
    sources = [c for c in ("fftoday", "props") if c in final.columns]
    first = ours.sort("_t0").unique(KEY, keep="first").select(*KEY, ours_first="ours", sleeper_first="sleeper")
    return (
        final.with_columns(eq_all=pl.mean_horizontal("ours", "sleeper", *sources))
        .join(first, on=KEY)
        .with_columns(
            resid=pl.col("actual") - pl.col("eq_all"),
            drift_sleeper=pl.col("sleeper") - pl.col("sleeper_first"),
            drift_ours=pl.col("ours") - pl.col("ours_first"),
        )
        .drop_nulls(["drift_sleeper", "drift_ours"])
    )


def drift_test(rows: pl.DataFrame, drift: str) -> dict:
    parts = []
    for week in sorted(rows["week"].unique().to_list()):
        train, test = rows.filter(pl.col("week") != week), rows.filter(pl.col("week") == week)
        k = fit_k(train[drift].to_numpy(), train["resid"].to_numpy())
        parts.append(test.with_columns(cand=pl.col("eq_all") + k * pl.col(drift), k=pl.lit(k)))
    held = pl.concat(parts)
    res = bw.candidate(held, "cand", "eq_all")
    ship = res["t"] <= -res["t_critical"] and res["rmse_cand"] < res["rmse_eq_all"]
    return {"drift": drift, "k_mean": round(float(held["k"].mean()), 3),
            "k_range": f"{held['k'].min():.3f}..{held['k'].max():.3f}",
            "mean_abs_drift": round(float(rows[drift].abs().mean()), 3), **res,
            "verdict": "ships" if ship else "no"}


def self_check() -> None:
    t = pl.DataFrame({"at": ["2026-11-17T11:05:36+00:00", "2026-10-30T22:02:20+00:00",
                             "2026-11-10T22:31:53+00:00", "2026-12-06T13:03:23+00:00"]})
    got = t.select(s=slot_of(week_hour(_at("at"))))["s"].to_list()
    assert got == ["Tue 06", "Fri 18", None, "Sun 08"], got  # EST, EDT, off-slot, Sunday
    kick = pl.DataFrame({"at": ["2026-12-04T01:15:00+00:00"]})  # Thu 20:15 ET
    assert kick.select(h=week_hour(_at("at")))["h"][0] == 2 * 24 + 20.25
    rng = np.random.default_rng(0)
    d = rng.normal(0, 2, 5000)
    assert abs(fit_k(d, 0.3 * d + rng.normal(0, 3, d.size)) - 0.3) < 0.05
    print("self-check passed: slots (EST/EDT), Thursday kickoff hour, k recovered")


def main() -> None:
    self_check()
    labels = [label for label, _ in SLOTS]
    for league in store.read_table("leagues", "raw").iter_rows(named=True):
        name = league["name"].split()[0]
        with contextlib.redirect_stdout(io.StringIO()):
            scored, _, _, _ = bw.league_rows(league)
        scored = scored.filter(pl.col("season") == 2026, pl.col("week").is_in(list(WEEKS)))
        ours, slotted = panel(league, scored)
        print(f"\n=== {name}: complete player-games by group "
              f"{dict(slotted.unique(KEY).group_by('group').len().iter_rows())}, "
              f"weeks {sorted(slotted['week'].unique().to_list())}")
        print("(a) Sunday/Monday games (all 8 slots before kickoff): RMSE by slot")
        print(slot_table(slotted, "sun"))
        print(pl.DataFrame([step(slotted, "sun", p, c) for p, c in zip(labels, labels[1:])]))
        print("Thu 06 -> Thu 16 step for Thursday-night games:")
        print(pl.DataFrame([step(slotted, "thu_night", "Thu 06", "Thu 16")]))
        print(slot_table(slotted, "thu_night"))
        rows = drift_rows(league, scored, ours)
        print(f"(b) drift, final blendable rows n={rows.height}, weeks {sorted(rows['week'].unique().to_list())}")
        print(pl.DataFrame([drift_test(rows, "drift_sleeper"), drift_test(rows, "drift_ours")]))
    print("\nThe two leagues score the same games: read their verdicts as one test, not two.")


if __name__ == "__main__":
    main()
