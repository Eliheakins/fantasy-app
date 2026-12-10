"""How to combine the projection sources (extends issue #40).

Question. Does any other combination of the sources a row has (ours, Sleeper, FFToday less its
bias, prop-implied points) beat the shipped equal-weight mean of them on clean pre-kickoff rows?
Candidates:
  (i)   median of the available sources;
  (ii)  trimmed mean: mean of the middle two when a row has all four sources, the equal mean
        otherwise (on four-source rows it equals the median; it differs on three-source rows);
  (iii) QB-only Sleeper weight: w * Sleeper + (1 - w) * mean(other sources) for QBs, w fitted
        leave one week out (blend_weight.fit_weight); other positions keep the equal mean;
  (iv)  per-position source weights fitted leave one week out (least squares over the simplex,
        renormalized over the sources a row has), shrunk halfway toward 1/4 each.

Pre-registered rule. A candidate ships only if pooled RMSE is lower than the shipped mean with
paired per-week t <= -t_critical (df = weeks - 1) in both leagues. If none ships, #40 closes with
"keep the equal-weight mean".

Rows are blend_weight's: league_rows, filtered as its main() does (both projections, no
Questionable/Doubtful Sleeper 0). Run blend_weight.py itself for #40's own verdict.

Run from the repo root: uv run python research/combo_check.py
"""

import contextlib
import io

import numpy as np
import polars as pl
from scipy.optimize import minimize

import blend_weight as bw
from fantasy import store
from fantasy._scorecard import KEY
from fantasy.sim.league_projections import SLEEPER_ZEROED_STATUSES

SOURCES = ["ours", "sleeper", "fftoday", "props"]
SHRINK = 0.5  # halfway toward equal weights
pl.Config(tbl_rows=40, tbl_cols=14, tbl_width_chars=200, float_precision=3)


def softmax(theta: np.ndarray) -> np.ndarray:
    e = np.exp(theta - theta.max())
    return e / e.sum()


def predict(x: np.ndarray, w: np.ndarray) -> np.ndarray:
    """Weighted mean over the sources each row has (x: rows by sources, nan = missing)."""
    have = ~np.isnan(x)
    return np.nan_to_num(x) @ w / (have @ w)


def fit_simplex(x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Non-negative weights summing to 1 minimizing squared error of `predict`."""
    res = minimize(lambda th: float(np.mean((predict(x, softmax(th)) - y) ** 2)),
                   np.zeros(x.shape[1]), method="L-BFGS-B")
    return softmax(res.x)


def position_weights_lowo(rows: pl.DataFrame) -> tuple[pl.DataFrame, list[dict]]:
    """Candidate (iv): column `pos_w`, and the shrunk weights of each fit."""
    parts, fits = [], []
    for (pos,), g in rows.group_by("position"):
        for week in sorted(g["week"].unique().to_list()):
            train, test = g.filter(pl.col("week") != week), g.filter(pl.col("week") == week)
            w = fit_simplex(train.select(SOURCES).to_numpy().astype(float), train["actual"].to_numpy())
            w = (1 - SHRINK) * w + SHRINK / len(SOURCES)
            fits.append({"position": pos, "week": week, **dict(zip(SOURCES, w.round(3), strict=True))})
            parts.append(test.with_columns(pos_w=pl.Series(predict(test.select(SOURCES).to_numpy().astype(float), w))))
    return pl.concat(parts), fits


def qb_sleeper_lowo(rows: pl.DataFrame) -> tuple[pl.DataFrame, float]:
    """Candidate (iii): column `qb_w`, and the mean held-out Sleeper weight."""
    others = [s for s in SOURCES if s != "sleeper"]
    # leave_one_week_out blends its `ours` and `sleeper` columns; here `ours` is the others' mean
    qb = rows.filter(pl.col("position") == "QB").select(
        *KEY, pl.mean_horizontal(others).alias("ours"), "sleeper", "actual"
    )
    held = bw.leave_one_week_out(qb)
    out = rows.join(held.select(*KEY, "fitted"), on=KEY, how="left").with_columns(
        qb_w=pl.coalesce("fitted", "eq_all")
    ).drop("fitted")
    return out, float(held["w"].mean())


def self_check() -> None:
    rng = np.random.default_rng(1)
    truth = rng.gamma(2.0, 4.0, 6000)
    x = np.column_stack([truth + rng.normal(0, s, truth.size) for s in (1.0, 2.0, 4.0, 4.0)])
    x[rng.random(truth.size) < 0.5, 3] = np.nan  # the fourth source on half the rows
    w = fit_simplex(x, truth)
    assert w[0] > 0.6 and w[0] > w[1] > max(w[2], w[3]) and abs(w.sum() - 1) < 1e-9, w
    assert np.allclose(predict(np.array([[1.0, 3.0, np.nan, np.nan]]), np.full(4, 0.25)), 2.0)
    print(f"self-check passed: precision-ordered weights recovered {w.round(2)}, missing sources renormalized")


def main() -> None:
    self_check()
    for league in store.read_table("leagues", "raw").iter_rows(named=True):
        name = league["name"].split()[0]
        with contextlib.redirect_stdout(io.StringIO()):
            scored, _, _, sources = bw.league_rows(league)
        assert sorted(sources) == ["fftoday", "props"], sources
        rows = scored.filter(
            pl.col("ours").is_not_null() & pl.col("sleeper").is_not_null()
            & ~(pl.col("status").is_in(list(SLEEPER_ZEROED_STATUSES)).fill_null(False) & (pl.col("sleeper") == 0))
        )
        n_src = pl.sum_horizontal([pl.col(s).is_not_null().cast(pl.Int32) for s in SOURCES])
        rows = rows.with_columns(
            eq_all=pl.mean_horizontal(SOURCES),
            median=pl.concat_list(SOURCES).list.drop_nulls().list.median(),
            n_src=n_src,
        ).with_columns(
            trim=pl.when(pl.col("n_src") == 4)
            .then((pl.sum_horizontal(SOURCES) - pl.max_horizontal(SOURCES) - pl.min_horizontal(SOURCES)) / 2)
            .otherwise(pl.col("eq_all"))
        )
        rows, qb_w = qb_sleeper_lowo(rows)
        rows, fits = position_weights_lowo(rows)
        print(f"\n=== {name}: n={rows.height}, weeks {sorted(rows['week'].unique().to_list())}, "
              f"rows by source count {dict(sorted(rows.group_by('n_src').len().iter_rows()))}")
        out = []
        for label, col in [("(i) median", "median"), ("(ii) trimmed", "trim"),
                           ("(iii) QB Sleeper w", "qb_w"), ("(iv) position w, shrunk", "pos_w")]:
            res = bw.candidate(rows, col, "eq_all")
            ship = res["t"] <= -res["t_critical"] and res["rmse_cand"] < res["rmse_eq_all"]
            out.append({"candidate": label, **res, "verdict": "ships" if ship else "no"})
        qb = rows.filter(pl.col("position") == "QB")
        out.append({"candidate": "(iii) QB rows only", **bw.candidate(qb, "qb_w", "eq_all"), "verdict": "info"})
        print(pl.DataFrame(out))
        print(f"(iii) mean held-out QB Sleeper weight {qb_w:.3f} (equal mean of 3 sources = 0.333)")
        print("(iv) mean shrunk weights by position:")
        print(pl.DataFrame(fits).group_by("position").agg(pl.col(SOURCES).mean()).sort("position"))
    print("\nThe two leagues score the same games: read their verdicts as one test, not two.")


if __name__ == "__main__":
    main()
