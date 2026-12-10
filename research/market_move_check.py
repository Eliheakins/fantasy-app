"""Does the 7-day change in FantasyCalc redraft value predict the shipped blend's miss next game?

Question: the trade market (FantasyCalc redraft values, `market_values_history`, daily since
2026-11-14) moves on news, role and recent games. Does a player's value change over the 7 days
before kickoff predict actual - shipped blend in that game, beyond the blend itself?

Rows: news_residual_check.league_panel (blend_weight.league_rows: our last snapshot before kickoff,
calibrated, paired with Sleeper, FFToday and props; residual = actual - their equal-weight mean, a
Questionable or Doubtful Sleeper 0 left out), 2026 weeks 7 to 13 (week 14 is not final).
Format per league from its settings: SUPER_FLEX -> qb2 else qb1, rec 1 -> ppr1 else ppr0.5,
10 teams (Colgate qb2_t10_ppr1, YinzBurgh qb1_t10_ppr0.5).
Value change: v1 = the last fetch before kickoff, v0 = the last fetch at least 7 days before v1
(6 hours of slack for the daily fetch time); change = v1 - v0, standardized within position and
week. Players without both values drop out, so the first usable games are week 11's Sunday games.
Model: resid = week effects + b_blend * blend + b_move * z(change), OLS, standard errors clustered
by team-game (only about three weeks, too few clusters to cluster by week). Also each week's own
b_move and a t over the weekly coefficients.

Ship rule (pre-registered): REPORT ONLY (about 4 weeks of data). State b_move, its t, and whether
it is worth revisiting: worth revisiting if |t| >= 2 in both leagues with the same sign in most
weeks; a layer would still need the held-out test in CLAUDE.md. The two leagues score the same
games: read them as one test.

Run from the repo root: uv run python research/market_move_check.py
"""

import json
from datetime import timedelta

import numpy as np
import polars as pl

from fantasy import store
from news_residual_check import league_panel

WEEKS = range(7, 14)
LAG = timedelta(days=7)
SLACK = timedelta(hours=6)
HISTORY = store.DATA_DIR / "archive" / "market_values_history.parquet"
pl.Config(tbl_rows=40, tbl_cols=12, tbl_width_chars=180, float_precision=3)


def league_format(league: dict) -> str:
    qb = "qb2" if "SUPER_FLEX" in league["roster_positions"] else "qb1"
    rec = json.loads(league["scoring_settings"]).get("rec", 0)
    return f"{qb}_t{league['num_teams']}_ppr{'1' if rec == 1 else '0.5'}"


def value_change(rows: pl.DataFrame, history: pl.DataFrame) -> pl.DataFrame:
    """rows (sleeper_id, kickoff, ...) with v1, v0 and change (see module docstring)."""
    h = history.select(
        "sleeper_id", "value", pl.col("fetched_at").str.to_datetime(time_zone="UTC", time_unit="us").alias("t")
    ).sort("t")
    r = rows.with_columns(pl.col("kickoff").dt.cast_time_unit("us") - timedelta(microseconds=1)).sort("kickoff")
    r = r.join_asof(h.rename({"t": "t1", "value": "v1"}), left_on="kickoff", right_on="t1", by="sleeper_id")
    r = r.with_columns(t0_max=pl.col("t1") - LAG + SLACK).drop_nulls("t0_max").sort("t0_max")
    r = r.join_asof(h.rename({"t": "t0", "value": "v0"}), left_on="t0_max", right_on="t0", by="sleeper_id")
    return r.drop_nulls(["v0", "v1"]).with_columns(change=pl.col("v1") - pl.col("v0"))


def ols_clustered(y: np.ndarray, x: np.ndarray, groups: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Coefficients and CR1 cluster-robust standard errors."""
    n, k = x.shape
    bread = np.linalg.pinv(x.T @ x)
    beta = bread @ x.T @ y
    u = y - x @ beta
    ids = np.unique(groups)
    scores = np.array([x[groups == g].T @ u[groups == g] for g in ids])
    g = len(ids)
    v = bread @ (scores.T @ scores) @ bread * g / (g - 1) * (n - 1) / (n - k)
    return beta, np.sqrt(np.diag(v))


def fit(d: pl.DataFrame) -> dict[str, float | int]:
    """resid on week dummies, blend and z; b_move, its clustered t, b_blend."""
    weeks = sorted(d["week"].unique().to_list())
    dummies = np.column_stack([(d["week"] == w).to_numpy().astype(float) for w in weeks])
    x = np.column_stack([dummies, d["blend"].to_numpy(), d["z"].to_numpy()])
    groups = (d["week"].cast(pl.String) + d["team"]).to_numpy()
    beta, se = ols_clustered(d["resid"].to_numpy(), x, groups)
    return {"n": d.height, "weeks": len(weeks), "clusters": len(np.unique(groups)),
            "b_move": round(float(beta[-1]), 3), "t_move": round(float(beta[-1] / se[-1]), 2),
            "b_blend": round(float(beta[-2]), 3), "t_blend": round(float(beta[-2] / se[-2]), 2)}


def self_check() -> None:
    """A known move effect is recovered; pure noise gives a small t; the 7-day pairing is right."""
    rng = np.random.default_rng(3)
    n = 3 * 600
    z = rng.normal(size=n)
    blend = rng.gamma(2, 5, n)
    d = pl.DataFrame({"week": np.repeat([11, 12, 13], 600), "team": np.tile([f"T{i}" for i in range(30)], n // 30),
                      "blend": blend, "z": z, "resid": 0.8 * z - 0.1 * blend + rng.normal(0, 6, n)})
    res = fit(d)
    assert abs(res["b_move"] - 0.8) < 0.4 and res["t_move"] > 2, res
    noise = fit(d.with_columns(resid=pl.Series(rng.normal(0, 6, n))))
    assert abs(noise["t_move"]) < 3, noise
    hist = pl.DataFrame({"sleeper_id": "a", "value": [100.0, 150.0, 200.0],
                         "fetched_at": ["2026-11-14T11:05:00+00:00", "2026-11-15T13:04:00+00:00", "2026-11-22T13:06:00+00:00"]})
    kick = pl.Series(["2026-11-22T18:00:00"]).str.to_datetime(time_zone="UTC", time_unit="us")
    out = value_change(pl.DataFrame({"sleeper_id": ["a"], "kickoff": kick}), hist)
    assert out["change"].to_list() == [50.0], out  # 11-22 13:06 against 11-15 13:04, not 11-14
    print("self-check passed")


def main() -> None:
    self_check()
    history = pl.read_parquet(HISTORY)
    id_map = store.read_table("id_map").select("sleeper_id", pl.col("gsis_id").str.strip_chars()).drop_nulls().unique("gsis_id")
    no_events = pl.DataFrame(schema={"sleeper_id": pl.String, "at": pl.Datetime("us", "UTC"), "tag": pl.String})
    print(f"market history: {history.height} rows, formats {history['format'].unique().to_list()}, "
          f"fetches {history['fetched_at'].min()} to {history['fetched_at'].max()}")
    for league in store.read_table("leagues", "raw").iter_rows(named=True):
        fmt = league_format(league)
        panel = (
            league_panel(league, no_events, id_map)
            .filter((pl.col("season") == 2026) & pl.col("week").is_in(list(WEEKS)))
            .with_columns(blend=pl.col("actual") - pl.col("resid"))
            .join(id_map, on="gsis_id", how="left")
        )
        d = value_change(panel, history.filter(pl.col("format") == fmt)).with_columns(
            z=((pl.col("change") - pl.col("change").mean()) / pl.col("change").std()).over("position", "week")
        ).drop_nulls("z")
        print(f"\n=== {league['name'].strip()} ({fmt}): {panel.height} player-games weeks 7-13, "
              f"{d.height} with a 7-day value change, weeks {sorted(d['week'].unique().to_list())}")
        print(d.group_by("week").agg(pl.len().alias("n"), pl.col("change").std().alias("sd_change"),
                                     pl.corr("z", "resid").alias("r_z_resid")).sort("week"))
        pooled = fit(d)
        by_pos = [{"position": p, **fit(g)} for (p,), g in d.group_by("position") if g.height > 50]
        weekly = [{"week": w, **fit(g)} for (w,), g in d.group_by("week")]
        b = np.array([r["b_move"] for r in weekly])
        t_weeks = float(b.mean() / (b.std(ddof=1) / np.sqrt(len(b)))) if len(b) > 1 and b.std(ddof=1) > 0 else float("nan")
        print(pl.DataFrame([{"position": "ALL", **pooled}, *sorted(by_pos, key=lambda r: r["position"])]))
        print(pl.DataFrame(sorted(weekly, key=lambda r: r["week"])).select("week", "n", "b_move", "t_move"))
        print(f"t over weekly b_move ({len(b)} weeks): {t_weeks:.2f}; same sign as pooled in "
              f"{int((np.sign(b) == np.sign(pooled['b_move'])).sum())}/{len(b)} weeks")
    print("\nPre-registered REPORT ONLY. The two leagues score the same games: read them as one test.")


if __name__ == "__main__":
    main()
