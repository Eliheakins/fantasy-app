"""Margin-removal arm for the anytime-TD test (props_td_check.py): does taking the bookmaker's
margin out of the "Yes" prices change the market's edge over Sleeper and ours?

Every archived anytime-TD outcome is a one-sided "Yes" price (no "No" side at any book), so
two-way normalization is impossible; the script checks and says so. Arms, all averaged over books
per player:
  p_raw     implied probability with the margin left in (the reference)
  p_game    per game and book, p = s * q with one s for the whole game (both teams), set so the
            game's expected touchdowns sum(-ln(1 - p)) equal the fitted expected count
            (a + b * implied total, summed over the two teams; a, b from props_td_check). The
            Poisson form, not sum(p), because a player can score twice.
  p_shrink  logistic recalibration logit(p) = alpha + beta * logit(p_raw), fit leave one week out
            on the scored rows (each week predicted by alpha, beta from the other weeks)
  p_power, p_mult: props_td_check's per-team power and multiplicative de-vig, for comparison.
Rows: props_td_check's (all three forecasts, final game, player active), 2026 weeks 7 to 13
only. Brier and log loss; paired differences against Sleeper and ours with t clustered by game.

Ship rule (pre-registered): REPORT ONLY. Fewer than 4 automatic slates, so the direction and t are
stated and no decision is taken before week 17.

Run from the repo root: OMP_NUM_THREADS=3 uv run python research/props_td_devig_check.py
"""

import json
import sys
from pathlib import Path

import numpy as np
import polars as pl
from scipy.optimize import minimize

import props_td_check as td
from fantasy import store

WEEKS = range(7, 14)  # clean scored weeks; week 14 is not final
ARMS = ("p_raw", "p_game", "p_shrink", "p_power", "p_mult")
OTHERS = ("p_sleeper", "p_ours")
pl.Config(tbl_rows=40, tbl_cols=12, tbl_width_chars=180, float_precision=4)


def two_way_available(odds_dir: Path) -> bool:
    """True when any archived anytime-TD market quotes a 'No' side."""
    for path in odds_dir.glob("*/*.json"):
        for book in json.loads(path.read_text()).get("bookmakers", []):
            for m in book.get("markets", []):
                if m["key"] == td.MARKET and any(o.get("name") == "No" for o in m["outcomes"]):
                    return True
    return False


def game_scaled(matched: pl.DataFrame, fit: tuple[float, float]) -> pl.DataFrame:
    """p_game and p_raw per event and player (see module docstring)."""
    a, b = fit
    parts = []
    for _, g in matched.group_by("event_id", "book"):
        teams = g.unique("team")
        target = float((a + b * teams["implied"]).sum())
        parts.append(g.with_columns(p_game=pl.Series(td.solve_scale(g["q"].to_numpy(), target, False))))
    return pl.concat(parts).group_by("event_id", "gsis_id").agg(pl.col("q").mean().alias("p_raw"), pl.col("p_game").mean())


def logit(p: np.ndarray) -> np.ndarray:
    p = np.clip(p, td.EPS, 1 - td.EPS)
    return np.log(p / (1 - p))


def fit_shrink(x: np.ndarray, y: np.ndarray) -> tuple[float, float]:
    """alpha, beta of a logistic regression of y on logit-probability x."""
    def nll(w: np.ndarray) -> float:
        p = 1 / (1 + np.exp(-(w[0] + w[1] * x)))
        return float(td.losses(p, y)[1].sum())

    w = minimize(nll, np.array([0.0, 1.0]), method="Nelder-Mead").x
    return float(w[0]), float(w[1])


def shrink_lowo(rows: pl.DataFrame) -> pl.DataFrame:
    """Adds p_shrink, each week predicted by a fit on the other weeks."""
    parts = []
    for (week,), test in rows.group_by("week"):
        train = rows.filter(pl.col("week") != week)
        alpha, beta = fit_shrink(logit(train["p_raw"].to_numpy()), train["scored"].to_numpy())
        p = 1 / (1 + np.exp(-(alpha + beta * logit(test["p_raw"].to_numpy()))))
        parts.append(test.with_columns(p_shrink=pl.Series(p), alpha=pl.lit(alpha), beta=pl.lit(beta)))
    return pl.concat(parts)


def score(rows: pl.DataFrame) -> pl.DataFrame:
    y = rows["scored"].to_numpy()
    games = rows["game_id"].to_numpy()
    loss = {c: td.losses(rows[c].to_numpy(), y) for c in (*ARMS, *OTHERS)}
    out = [{"forecast": c, "n": len(y), "mean_p": float(rows[c].mean()), "brier": float(b.mean()), "log_loss": float(lg.mean())}
           for c, (b, lg) in loss.items()]
    for arm in ARMS:
        for other in OTHERS:
            db, dl = loss[arm][0] - loss[other][0], loss[arm][1] - loss[other][1]
            out.append({"forecast": f"{arm} - {other}", "n": len(y), "brier": float(db.mean()), "log_loss": float(dl.mean()),
                        "t_brier": td.clustered_mean_t(db, games), "t_log": td.clustered_mean_t(dl, games)})
    return pl.DataFrame(out)


def self_check() -> None:
    """The shrink recovers a known recalibration; game scaling hits its target."""
    rng = np.random.default_rng(2)
    q = rng.uniform(0.05, 0.6, 20000)
    true = 1 / (1 + np.exp(-(-0.3 + 0.8 * logit(q))))
    y = (rng.random(q.size) < true).astype(float)
    alpha, beta = fit_shrink(logit(q), y)
    assert abs(alpha + 0.3) < 0.08 and abs(beta - 0.8) < 0.06, (alpha, beta)
    p = td.solve_scale(q[:24], 5.0, False)
    assert np.isclose(-np.log1p(-p).sum(), 5.0)
    print("self-check passed")


def build_rows() -> tuple[pl.DataFrame, pl.DataFrame, tuple[float, float]]:
    """props_td_check's pipeline (same functions, same joins), keeping book-level prices."""
    prices = td.load_prices(td.ODDS_DIR)
    schedule = store.read_table("nfl_schedules", "raw")
    stats = store.read_table("nfl_player_stats", "raw")
    fit = td.team_td_fit(stats, schedule)
    matched = td.match_players(prices, store.read_table("sleeper_players", "raw"), store.read_table("id_map"))
    games = td.team_totals(schedule).with_columns(gameday=pl.col("gameday").cast(pl.String))
    matched = matched.with_columns(
        gameday=pl.col("kick").dt.convert_time_zone("America/New_York").dt.strftime("%Y-%m-%d")
    ).join(games, on=["gameday", "team"]).filter(pl.col("week").is_in(list(WEEKS)) & (pl.col("season") == 2026))
    market = td.devig(matched, fit).filter(pl.col("gsis_id").is_not_null())
    # the whole listed field enters the scaling, as in td.devig
    market = market.join(game_scaled(matched, fit), on=["event_id", "gsis_id"])
    final = matched.filter(pl.col("home_score").is_not_null()).select("event_id").unique()
    rows = (
        market.join(td.sleeper_probs(pl.read_parquet(td.SLEEPER_SNAPSHOTS), market), on=["event_id", "sleeper_id"])
        .join(td.ours_probs(store.read_table("nfl_ff_opportunity", "raw"), market), on=["event_id", "gsis_id"])
        .drop_nulls(["p_sleeper", "p_ours"])
        .join(final, on="event_id")
        .join(td.outcomes(stats, store.read_table("nfl_snaps", "raw")), on=["gsis_id", "season", "week"])
    )
    return rows, matched, fit


def main() -> None:
    self_check()
    two_way = two_way_available(td.ODDS_DIR)
    print(f"'No' prices in the archive: {two_way} -> "
          f"{'two-way normalization possible' if two_way else 'one-sided only: game-level proportional scaling and a fitted shrink'}")
    rows, matched, fit = build_rows()
    print(f"team TDs = {fit[0]:.3f} + {fit[1]:.4f} * implied total (2019-2025)")
    print(f"scored rows: n {rows.height} in {rows['event_id'].n_unique()} games, {int(rows['scored'].sum())} scored")
    print(rows.group_by("week").agg(pl.len().alias("n"), pl.col("event_id").n_unique().alias("games"),
                                    pl.col("books").mean().alias("books")).sort("week"))
    margin = matched.group_by("event_id", "book").agg(pl.col("q").sum()).select(pl.col("q").mean())
    print(f"mean sum of raw 'Yes' probabilities per game and book: {margin.item():.2f}")
    rows = shrink_lowo(rows)
    print(rows.group_by("week").agg(pl.col("alpha").first(), pl.col("beta").first()).sort("week"))
    print(score(rows))
    print("Pre-registered REPORT ONLY: no ship decision before week 17.")


if __name__ == "__main__":
    sys.exit(main())
