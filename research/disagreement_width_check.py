"""Test 9: does source disagreement predict how big the miss is?

Question: on player-games where at least MIN_SOURCES of the blend's sources (ours, Sleeper with a
Questionable or Doubtful 0 as missing, FFToday less FFTODAY_BIAS, prop-implied points) have a
value, does the cross-source SD (sample SD of those values) predict |actual - blend|, and does
widening or narrowing the app's player spread with it score better?

Rows: clean 2026 weeks 7 to 13 (a week with no row of MIN_SOURCES sources drops out, and the
t threshold becomes the stricter t(weeks - 1) value), the player-games `scorecard_check` scores (played), blend of at
least MIN_MEAN, the shipped blend (equal mean of the sources a row has) as the point forecast.

(a) OLS of |actual - blend| on cross-source SD, the blend and position dummies; t from
    week-clustered and HC1 standard errors.
(b) The app's player distribution (blend times the size-tier quantile ratios) scaled around the
    blend by s = max(a + b * SD / blend, MIN_SCALE): q' = blend + s * (q - blend). (a, b) fit by
    least quantile CRPS leave one week out (each week scored by a, b fit on the other six), then
    CRPS against the unscaled app spread, paired per-week t.

Pre-registered ship rule (written before the run): ships only if, in BOTH leagues, the pooled
held-out CRPS is lower with paired per-week t <= -2.447 (two-sided 5%, 6 df, 7 weeks) AND the 80%
interval coverage (randomized PIT, as `scorecard_check`) moves closer to 80%. The two leagues score
the same games, so passing in both is one test passed twice, not two.

Run from the repo root after scorecard_check.py has cached its rows:
    uv run python research/disagreement_width_check.py
"""

import numpy as np
import polars as pl
from scipy.optimize import minimize
from scipy.stats import norm
from scipy.stats import t as student_t

from fantasy import store
from scorecard_check import (
    LEVELS,
    MIN_MEAN,
    WEEKS,
    app_quantiles,
    covered,
    crps_quantiles,
    pit_quantiles,
    player_rows,
    source_columns,
)

MIN_SOURCES = 3
MIN_SCALE = 0.05  # keeps the scaled spread positive
T_CRITICAL = -2.447  # t(6), two-sided 5%, as pre-registered for 7 weeks
pl.Config(tbl_rows=20, tbl_cols=14, tbl_width_chars=200, float_precision=3)


def scale_of(params: np.ndarray, ratio: np.ndarray) -> np.ndarray:
    return np.maximum(params[0] + params[1] * ratio, MIN_SCALE)


def scaled(q: np.ndarray, mean: np.ndarray, s: np.ndarray) -> np.ndarray:
    return mean[:, None] + s[:, None] * (q - mean[:, None])


def fit(q: np.ndarray, mean: np.ndarray, ratio: np.ndarray, y: np.ndarray) -> np.ndarray:
    """(a, b) with the least mean quantile CRPS, from (1, 0) (the app as it is)."""
    loss = lambda p: crps_quantiles(scaled(q, mean, scale_of(p, ratio)), y).mean()  # noqa: E731
    return minimize(loss, np.array([1.0, 0.0]), method="Nelder-Mead", options={"xatol": 1e-4, "fatol": 1e-6}).x


def ols(y: np.ndarray, x: np.ndarray, groups: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Coefficients with HC1 and cluster-robust (by `groups`, small-sample corrected) SEs."""
    n, k = x.shape
    xtx_inv = np.linalg.inv(x.T @ x)
    beta = xtx_inv @ x.T @ y
    e = y - x @ beta
    hc1 = xtx_inv @ (x.T * e**2) @ x @ xtx_inv * n / (n - k)
    meat = np.zeros((k, k))
    ids = np.unique(groups)
    for g in ids:
        sg = x[groups == g].T @ e[groups == g]
        meat += np.outer(sg, sg)
    m = len(ids)
    cluster = xtx_inv @ meat @ xtx_inv * (m / (m - 1)) * ((n - 1) / (n - k))
    return beta, np.sqrt(np.diag(hc1)), np.sqrt(np.diag(cluster))


def self_check() -> None:
    """Noise that grows with SD / blend: the fit recovers the slope and the scaled spread wins."""
    rng = np.random.default_rng(1)
    n = 6000
    mean = np.full(n, 10.0)
    ratio = rng.uniform(0, 0.5, n)
    q = mean[:, None] + 4 * norm.ppf(LEVELS)[None, :]
    y = mean + 4 * (0.6 + 1.6 * ratio) * rng.standard_normal(n)
    a, b = fit(q, mean, ratio, y)
    assert abs(a - 0.6) < 0.1 and abs(b - 1.6) < 0.3, (a, b)
    beta, _, _ = ols(np.abs(y - mean), np.column_stack([np.ones(n), ratio]), rng.integers(0, 7, n))
    assert beta[1] > 0
    print(f"self-check passed: scale fit a {a:.2f} (0.6), b {b:.2f} (1.6)")


def disagreement_rows(league: dict) -> pl.DataFrame:
    rows = player_rows(league)
    sources = source_columns(rows)
    return rows.filter(
        pl.col("actual").is_not_null() & (pl.col("blend") >= MIN_MEAN) & (pl.col("n_sources") >= MIN_SOURCES)
    ).with_columns(
        pl.concat_list(*sources).list.drop_nulls().list.std(ddof=1).alias("src_sd"),
        (pl.col("actual") - pl.col("blend")).abs().alias("abs_err"),
    ).with_columns((pl.col("src_sd") / pl.col("blend")).alias("sd_ratio"))


def regression(d: pl.DataFrame) -> None:
    dummies = [(d["position"] == p).cast(pl.Float64).to_numpy() for p in ("RB", "WR", "TE")]
    x = np.column_stack([np.ones(d.height), d["src_sd"].to_numpy(), d["blend"].to_numpy(), *dummies])
    beta, se_hc1, se_cl = ols(d["abs_err"].to_numpy(), x, d["week"].to_numpy())
    names = ["const", "src_sd", "blend", "RB", "WR", "TE"]
    print(pl.DataFrame({
        "term": names, "coef": beta.round(3), "t_hc1": (beta / se_hc1).round(2), "t_week_cluster": (beta / se_cl).round(2),
    }))
    print(f"src_sd: median {d['src_sd'].median():.2f}, p90 {d['src_sd'].quantile(0.9):.2f}; "
          f"mean |miss| {d['abs_err'].mean():.2f}")


def width_test(d: pl.DataFrame, league_id: str) -> dict[str, object]:
    q = app_quantiles(d, league_id)
    mean, ratio, y, week = (d[c].to_numpy() for c in ("blend", "sd_ratio", "actual", "week"))
    held = np.empty_like(q)
    params = []
    for w in sorted(set(week.tolist())):
        test = week == w
        p = fit(q[~test], mean[~test], ratio[~test], y[~test])
        params.append(p)
        held[test] = scaled(q[test], mean[test], scale_of(p, ratio[test]))
    c_app, c_new = crps_quantiles(q, y), crps_quantiles(held, y)
    by_week = pl.DataFrame({"week": week, "app": c_app, "new": c_new}).group_by("week").agg(
        pl.col("app").mean(), pl.col("new").mean()
    ).sort("week")
    diff = (by_week["new"] - by_week["app"]).to_numpy()
    t = float(diff.mean() / (diff.std(ddof=1) / np.sqrt(diff.size)))
    cov_app = float(covered(pit_quantiles(q, y), 0.8).mean())
    cov_new = float(covered(pit_quantiles(held, y), 0.8).mean())
    lower = c_new.mean() < c_app.mean()
    # a week with no row of MIN_SOURCES sources drops out; then the stricter t(weeks - 1) applies
    critical = min(T_CRITICAL, float(student_t.ppf(0.025, diff.size - 1)))
    passes = lower and t <= critical and abs(cov_new - 0.8) < abs(cov_app - 0.8)
    a, b = np.mean(params, axis=0)
    print(by_week.with_columns((pl.col("new") - pl.col("app")).alias("diff")))
    return {
        "n": d.height, "a_mean": round(float(a), 3), "b_mean": round(float(b), 3),
        "crps_app": round(float(c_app.mean()), 4), "crps_scaled": round(float(c_new.mean()), 4),
        "change_%": round(100 * float(c_new.mean() / c_app.mean() - 1), 2), "t": round(t, 2),
        "weeks_better": f"{int((diff < 0).sum())}/{diff.size}", "t_needed": round(critical, 3),
        "cov80_app": round(cov_app, 3), "cov80_scaled": round(cov_new, 3), "passes": passes,
    }


def main() -> None:
    self_check()
    results = []
    for league in store.read_table("leagues", "raw").iter_rows(named=True):
        name = league["name"].split()[0]
        d = disagreement_rows(league)
        print(f"\n=== {name}: {d.height} player-games with >= {MIN_SOURCES} sources, "
              f"weeks {sorted(d['week'].unique().to_list())}, by position "
              f"{dict(d.group_by('position').len().sort('position').iter_rows())}")
        print("(a) |actual - blend| on cross-source SD, blend and position (QB the base)")
        regression(d)
        print("(b) app spread scaled by a + b * SD / blend, leave one week out; per-week CRPS")
        results.append({"league": name, **width_test(d, league["league_id"])})
    print(pl.DataFrame(results))
    ships = all(r["passes"] for r in results)
    print(f"verdict: {'ships' if ships else 'does not ship'} (pre-registered rule: lower pooled CRPS, "
          f"t <= {T_CRITICAL} (stricter t(5) if only 6 weeks) and 80% coverage closer to 80%, in both leagues)")


if __name__ == "__main__":
    main()
