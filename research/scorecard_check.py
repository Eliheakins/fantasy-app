"""Test 8 (measurement, no ship rule): how well calibrated are the app's distributions on clean
2026 weeks 7 to 13?

Question: around the shipped point forecast (the equal-weight mean of every source a row has:
ours, Sleeper, FFToday less FFTODAY_BIAS, prop-implied points; a Questionable or Doubtful
Sleeper 0 counts as missing, `sim/blend.py`), are the app's own spreads right?

(a) Player level. The app's player distribution is the blend times the size-tier quantile
    ratios in `marginals` (99 levels, tier picked from the projection, as `_engine._draw_points`
    and the sampler do). Scored on the player-games the scorecard scores (a stat line, or
    offensive snaps and no stat line as 0; a player who sat is left out) with a blend of at least
    MIN_MEAN: quantile CRPS (2 x mean pinball over the 99 levels), PIT deciles
    and 50% and 80% central-interval coverage, by position.
(b) Team level. Each manager's actual starters (`matchup_players.is_starter`), each skill starter
    at his latest pre-kickoff blend (0 when he has none, as the scoreboard reads a missing value),
    K and DEF at the unit's latest pre-kickoff `streaming_snapshots` projection, league mean when
    missing. Spread: the app's team-score model (`stages/calibration.team_week_scores`: size-tier
    cv, same-team role correlations, league K and DEF variance, DRIFT_SD), normal. Against
    `matchups.points`: CRPS, PIT deciles, 50% and 80% coverage.
(c) Weekly win probability, the app's method (`_scoreboard._projected_week`): one joint draw of
    every starter in the week through `sim/sampler.py` (Gaussian copula over same-team and opposing
    role correlations, quantile-ratio marginals by size tier), K and DEF as normal draws, chance
    of winning = share of draws ahead. Everyone is drawn as playing (the archived chance of playing
    is not kept). The normal approximation of the difference of the (b) distributions is shown
    alongside. Brier, reliability table, against a coin flip (0.25) and the projected favorite's
    win share.

The two leagues score the same NFL games: read them as one test reported twice.
Run from the repo root: uv run python research/scorecard_check.py  (--rebuild redoes the cache)
"""

import math
import sys
from pathlib import Path

import numpy as np
import polars as pl
from scipy.stats import norm

import blend_weight as bw
from fantasy import store
from fantasy._scorecard import (
    KEY, _at, _kickoff_frame, _last_before_kickoff, _sleeper_points, with_zero_point_games,
)
from fantasy.sim.calibration import calibrated, tier_of
from fantasy.sim.league_data import load_league_data
from fantasy.sim.league_projections import SLEEPER_ZEROED_STATUSES
from fantasy.sim.lineup import Player
from fantasy.sim.odds import DEFAULT_SIMS, DRIFT_SD, lineup_moments
from fantasy.sim.sampler import LEVELS, Slate, correlation_matrix, sample_points
from fantasy.store import SKILL
from fantasy.teams import TEAM_MAP

SEASON = 2026
WEEKS = tuple(range(7, 14))  # clean scored weeks; 14 is not final
MIN_MEAN = 0.5  # the marginals are fit on means above this
SEED = 11  # _engine.LINEUP_SEED
KD_SEED_OFFSET = 1000
SCRATCH = Path(__file__).parent / "scratch"
PROB_BINS = [0.0, 0.2, 0.35, 0.5, 0.65, 0.8, 1.0001]
pl.Config(tbl_rows=40, tbl_cols=16, tbl_width_chars=220, float_precision=3, fmt_str_lengths=80)


# ---------- player rows: the pre-kickoff blend and its sources ----------


def build_player_rows(league: dict) -> pl.DataFrame:
    """KEY, team, position, ours, sleeper (Q/D 0 as null), one column per outside source, status,
    blend, n_sources, actual (null without a stat line) for every final 2026 game in WEEKS that
    has one of our snapshots before kickoff. Pairing as `blend_weight.league_rows`."""
    lid = league["league_id"]
    snaps = store.read_table("proj_snapshots", "archive").filter(
        (pl.col("league_id") == lid) & (pl.col("season") == SEASON) & pl.col("week").is_in(WEEKS)
    )
    games = with_team(snaps.select(*KEY).unique(), lid)
    kick = _kickoff_frame(games, store.read_table("nfl_schedules", "raw"))
    final = store.read_table("team_games").filter(pl.col("points_for").is_not_null()).select("season", "week", "team")
    window = (
        games.drop_nulls("position")
        .join(final, on=["season", "week", "team"], how="semi")
        .join(kick, on=["season", "week", "team"])
    )
    picked = _last_before_kickoff(snaps, window.select(*KEY, "kickoff"))
    ours = calibrated(
        picked.join(window.select(*KEY, "position"), on=KEY).rename({"learned": "projection"})
    ).select(*KEY, "fetched_at", pl.col("projection").alias("ours"))
    id_map = store.read_table("id_map").select("sleeper_id", "gsis_id")
    sleeper = _sleeper_points(store.read_table("sleeper_proj_snapshots", "archive"), league, id_map, games)
    rows = ours.join(bw.paired_sleeper(ours, sleeper, window).drop("pair_gap_min"), on=KEY, how="left")
    outside = bw.outside_points(league, games)
    props = bw.props_points(league, games)
    if props is not None:
        outside["props"] = props
    for source, frame in outside.items():
        rows = rows.join(bw.paired_sleeper(ours, frame, window, source).drop("pair_gap_min"), on=KEY, how="left")
    status = (
        store.read_table("nfl_injuries", "raw")
        .filter(pl.col("game_type") == "REG")
        .select("gsis_id", "season", "week", pl.col("report_status").alias("status"))
        .unique(["gsis_id", "season", "week"], keep="first")
    )
    team_games = store.read_table("team_games")
    points = with_zero_point_games(
        store.read_table("player_points").filter(pl.col("league_id") == lid).select(*KEY, "points"),
        games, store.read_table("nfl_snaps", "raw"), team_games,
    ).select(*KEY, pl.col("points").alias("actual"))
    sources = ["ours", "sleeper", *sorted(outside)]
    return (
        rows.drop("fetched_at")
        .join(window.select(*KEY, "team", "position"), on=KEY)
        .join(status, on=["gsis_id", "season", "week"], how="left")
        .with_columns(
            pl.when(pl.col("status").is_in(list(SLEEPER_ZEROED_STATUSES)) & (pl.col("sleeper") == 0))
            .then(None)
            .otherwise(pl.col("sleeper"))
            .alias("sleeper")
        )
        .with_columns(
            pl.mean_horizontal(*sources).alias("blend"),
            pl.sum_horizontal(*(pl.col(s).is_not_null().cast(pl.Int32) for s in sources)).alias("n_sources"),
        )
        .join(points, on=KEY, how="left")
    )


def with_team(keys: pl.DataFrame, league_id: str) -> pl.DataFrame:
    """KEY rows plus team and position. `proj_baseline` has past-week rows only for games a player
    played, so a starter who sat takes the team of his nearest 2026 week there.
    shortcut: a player traded around a game he sat takes the nearer team; rare, fine for 7 weeks."""
    meta = (
        store.read_table("proj_baseline")
        .filter((pl.col("league_id") == league_id) & (pl.col("season") == SEASON))
        .select("gsis_id", "week", "team", "position")
        .unique(["gsis_id", "week"])
        .sort("week")
    )
    return (
        keys.sort("week")
        .join_asof(meta, on="week", by="gsis_id", strategy="nearest")
        .select(*KEY, "team", "position")
    )


def player_rows(league: dict, rebuild: bool = False) -> pl.DataFrame:
    path = SCRATCH / f"scorecard_rows_{league['league_id']}.parquet"
    if rebuild or not path.exists():
        build_player_rows(league).write_parquet(path)
    return pl.read_parquet(path)


def source_columns(rows: pl.DataFrame) -> list[str]:
    fixed = {*KEY, "team", "position", "status", "blend", "n_sources", "actual"}
    return [c for c in rows.columns if c not in fixed]


# ---------- the app's player distribution ----------


def ratio_shapes(league_id: str) -> tuple[dict[str, np.ndarray], dict[str, list[float]]]:
    """'POS' and 'POS:tier' -> the 99 quantile ratios, and the tier edges per position, as
    `_engine._draw_points` reads them."""
    m = store.read_table("marginals").filter(pl.col("league_id") == league_id)
    ratios = {
        (p if t < 0 else f"{p}:{t}"): g.sort("tau")["ratio"].to_numpy()
        for (p, t), g in m.group_by("position", "tier")
    }
    assert all(len(r) == len(LEVELS) for r in ratios.values())
    edges: dict[str, dict[int, float]] = {}
    for p, t, upper in m.filter(pl.col("tier").is_in([0, 1])).select("position", "tier", "proj_max").unique().iter_rows():
        edges.setdefault(p, {})[t] = upper
    return ratios, {p: [e[0], e[1]] for p, e in edges.items() if len(e) == 2}


def shape_key(position: str, value: float, edges: dict[str, list[float]]) -> str:
    return f"{position}:{tier_of(edges[position], value)}" if position in edges else position


def app_quantiles(rows: pl.DataFrame, league_id: str) -> np.ndarray:
    """(n, 99) quantiles of each row's points: blend times its size tier's ratios."""
    ratios, edges = ratio_shapes(league_id)
    shape = np.vstack([ratios[shape_key(p, v, edges)] for p, v in zip(rows["position"], rows["blend"], strict=True)])
    return rows["blend"].to_numpy()[:, None] * shape


def crps_quantiles(q: np.ndarray, y: np.ndarray) -> np.ndarray:
    """2 x mean pinball loss over LEVELS: the quantile approximation of CRPS, per row."""
    diff = q - y[:, None]
    return 2 * np.mean(((y[:, None] < q) - LEVELS[None, :]) * diff, axis=1)


def pit_quantiles(q: np.ndarray, y: np.ndarray, seed: int = 0) -> np.ndarray:
    """Randomized PIT of y in each row's 99 quantiles (levels k/100). The low size tiers put up to
    half their mass at exactly 0, so a tie draws uniformly over the levels it spans; otherwise the
    level is interpolated. Beyond the 1% and 99% quantiles: uniform in that tail."""
    rng = np.random.default_rng(seed)
    out = np.empty(y.size)
    for k, (row, v) in enumerate(zip(q, y, strict=True)):
        lo, hi = np.searchsorted(row, v, "left"), np.searchsorted(row, v, "right")
        if hi > lo:  # v equals quantiles lo..hi-1: the mass between levels lo/100 and (hi+1)/100
            out[k] = rng.uniform(lo / 100, (hi + 1) / 100)
        elif lo == 0:
            out[k] = rng.uniform(0, 0.01)
        elif lo == row.size:
            out[k] = rng.uniform(0.99, 1)
        else:
            out[k] = np.interp(v, row, LEVELS)
    return out


def covered(pit: np.ndarray, width: float) -> np.ndarray:
    """Inside the central `width` interval, read from the randomized PIT so a point mass at 0
    does not count as covered at every level it spans."""
    return np.abs(pit - 0.5) <= width / 2


def crps_normal(mu: np.ndarray, sd: np.ndarray, y: np.ndarray) -> np.ndarray:
    z = (y - mu) / sd
    return sd * (z * (2 * norm.cdf(z) - 1) + 2 * norm.pdf(z) - 1 / math.sqrt(math.pi))


def deciles(pit: np.ndarray) -> list[float]:
    counts = np.histogram(np.clip(pit, 0, 1 - 1e-12), bins=np.linspace(0, 1, 11))[0]
    return [round(float(c) / len(pit), 3) for c in counts]


def self_check() -> None:
    """Quantile CRPS matches the normal closed form and PIT is uniform for a correct normal."""
    rng = np.random.default_rng(0)
    y = rng.normal(10, 4, 20000)
    q = np.tile(norm.ppf(LEVELS, 10, 4), (y.size, 1))
    exact = crps_normal(np.full(y.size, 10.0), np.full(y.size, 4.0), y).mean()
    approx = crps_quantiles(q, y).mean()
    assert abs(approx - exact) / exact < 0.03, (approx, exact)
    pit = pit_quantiles(q[:4000], y[:4000])
    assert max(abs(d - 0.1) for d in deciles(pit)) < 0.03 and abs(covered(pit, 0.8).mean() - 0.8) < 0.02
    # half the mass at 0, the rest exponential: PIT still flat
    zero = rng.random(8000) < 0.5
    y0 = np.where(zero, 0.0, rng.exponential(5, 8000))
    q0 = np.tile(np.where(LEVELS <= 0.5, 0.0, -5 * np.log(1 - (LEVELS - 0.5) / 0.5)), (8000, 1))
    d0 = deciles(pit_quantiles(q0, y0))
    assert max(abs(d - 0.1) for d in d0) < 0.03, d0
    print(f"self-check passed: quantile CRPS {approx:.3f} vs exact {exact:.3f}; PIT flat, also with "
          f"half the mass at 0; 80% holds 80%")


def player_level(rows: pl.DataFrame, league_id: str) -> None:
    d = rows.filter(pl.col("actual").is_not_null() & (pl.col("blend") >= MIN_MEAN))
    q, y = app_quantiles(d, league_id), d["actual"].to_numpy()
    d = d.with_columns(
        crps=pl.Series(crps_quantiles(q, y)), pit=pl.Series(pit_quantiles(q, y)),
    )
    d = d.with_columns(c50=pl.Series(covered(d["pit"].to_numpy(), 0.5)), c80=pl.Series(covered(d["pit"].to_numpy(), 0.8)))
    out = []
    for pos in ["ALL", *SKILL]:
        g = d if pos == "ALL" else d.filter(pl.col("position") == pos)
        out.append({
            "pos": pos, "n": g.height, "crps": round(float(g["crps"].mean()), 3),
            "mean_err": round(float((g["actual"] - g["blend"]).mean()), 2),
            "cov50": round(float(g["c50"].mean()), 3), "cov80": round(float(g["c80"].mean()), 3),
            "pit_deciles": " ".join(f"{v:.2f}" for v in deciles(g["pit"].to_numpy())),
        })
    print("(a) player level, app quantile-ratio distribution around the blend")
    print(pl.DataFrame(out))


# ---------- team level ----------


def kd_projections(league: dict) -> pl.DataFrame:
    """kind, unit, week, kd: each K and DEF unit's latest projection fetched before its kickoff."""
    s = store.read_table("streaming_snapshots", "archive").filter(
        (pl.col("league_id") == league["league_id"]) & pl.col("week").is_in(WEEKS)
    ).with_columns(
        pl.lit(SEASON, pl.Int64).alias("season"),
        pl.col("team").replace(TEAM_MAP).alias("team"),
    )
    kick = _kickoff_frame(s.select("season", "week").unique(), store.read_table("nfl_schedules", "raw"))
    return (
        s.with_columns(_at().alias("_at"))
        .join(kick, on=["season", "week", "team"])
        .filter(pl.col("_at") < pl.col("kickoff"))
        .sort("_at")
        .unique(["kind", "unit", "week"], keep="last")
        .select("kind", "unit", "week", pl.col("projection").alias("kd"))
    )


def starters(league: dict) -> pl.DataFrame:
    """roster_id, week, sleeper_id, gsis_id, position for each set starter in WEEKS."""
    players = store.read_table("sleeper_players", "raw").select("sleeper_id", "position")
    id_map = store.read_table("id_map").select("sleeper_id", "gsis_id")
    return (
        store.read_table("matchup_players", "raw")
        .filter((pl.col("league_id") == league["league_id"]) & pl.col("is_starter") & pl.col("week").is_in(WEEKS))
        .join(players, on="sleeper_id", how="left")
        .join(id_map, on="sleeper_id", how="left")
        .select("roster_id", "week", "sleeper_id", "gsis_id", "position")
    )


def team_rows(league: dict, rows: pl.DataFrame) -> tuple[pl.DataFrame, dict[tuple[int, int], list[tuple[str, str, float]]], dict[tuple[int, int], tuple[float, float]]]:
    """Per team-week: mean, sd (the app's normal team model), actual, missing skill starters.
    Also each team-week's skill starters (gsis_id, position, blend) and K/DEF (mean, var) for (c)."""
    data = load_league_data(league)
    blend = {(g, w): v for g, w, v in rows.select("gsis_id", "week", "blend").iter_rows()}
    kd = {(k, u, w): v for k, u, w, v in kd_projections(league).iter_rows()}
    actual = {
        (r, w): float(p) for r, w, p in store.read_table("matchups", "raw")
        .filter(pl.col("league_id") == league["league_id"]).select("roster_id", "week", "points").iter_rows()
    }
    out, skill_of, kd_of = [], {}, {}
    for (roster_id, week), g in starters(league).group_by("roster_id", "week"):
        players, missing, kd_mean, kd_var, kd_missing = [], 0, 0.0, 0.0, 0
        for r in g.iter_rows(named=True):
            pos = r["position"]
            if pos in SKILL:
                v = blend.get((r["gsis_id"], week))
                missing += v is None
                players.append(Player(r["gsis_id"] or r["sleeper_id"], pos, v or 0.0))
            elif pos in ("K", "DEF"):
                unit = r["gsis_id"] if pos == "K" else TEAM_MAP.get(r["sleeper_id"], r["sleeper_id"])
                league_mean = data.k_mean if pos == "K" else data.def_mean
                v = kd.get((pos, unit, week))
                kd_missing += v is None
                kd_mean += league_mean if v is None else v
                kd_var += data.k_var if pos == "K" else data.def_var
        mean, var, _ = lineup_moments(players, data.cv, data.pair_rho, data.cv_tiers)
        key = (int(roster_id), int(week))
        skill_of[key] = [(p.id, p.position, p.value) for p in players]
        kd_of[key] = (kd_mean, kd_var)
        out.append({
            "roster_id": key[0], "week": key[1], "mean": mean + kd_mean,
            "sd": math.sqrt(var + kd_var + DRIFT_SD**2), "actual": actual[key],
            "missing": missing, "kd_missing": kd_missing,
        })
    return pl.DataFrame(out), skill_of, kd_of


def team_level(teams: pl.DataFrame) -> None:
    mu, sd, y = (teams[c].to_numpy() for c in ("mean", "sd", "actual"))
    z = (y - mu) / sd
    d = teams.with_columns(
        crps=pl.Series(crps_normal(mu, sd, y)), pit=pl.Series(norm.cdf(z)), z=pl.Series(z)
    )
    print(f"(b) team level: {d.height} team-weeks; with a skill starter lacking a pre-kickoff blend "
          f"{int((d['missing'] > 0).sum())}; K or DEF at league mean {int(d['kd_missing'].sum())} slots")
    out = []
    for label, g in (("all", d), ("complete", d.filter(pl.col("missing") == 0))):
        out.append({
            "rows": label, "n": g.height, "crps": round(float(g["crps"].mean()), 2),
            "mean_err": round(float((g["actual"] - g["mean"]).mean()), 2),
            "z_sd": round(float(g["z"].std()), 3),
            "cov50": round(float((g["z"].abs() <= norm.ppf(0.75)).mean()), 3),
            "cov80": round(float((g["z"].abs() <= norm.ppf(0.9)).mean()), 3),
            "pit_deciles": " ".join(f"{v:.2f}" for v in deciles(g["pit"].to_numpy())),
        })
    print(pl.DataFrame(out))


# ---------- weekly win probability ----------


def week_draws(
    league: dict, rows: pl.DataFrame, week: int, lineups: dict[int, list[tuple[str, str, float]]],
    kd_of: dict[int, tuple[float, float]], n_sims: int,
) -> dict[int, np.ndarray]:
    """Each team's total points draws in `week`, as `_scoreboard._totals` builds them."""
    lid = league["league_id"]
    wk = rows.filter(pl.col("week") == week).with_columns(
        role=pl.col("position") + pl.col("blend").rank("ordinal", descending=True).over("team", "position").cast(pl.String)
    )
    info = {g: (t, r) for g, t, r in wk.select("gsis_id", "team", "role").iter_rows()}
    ids = sorted({i for lineup in lineups.values() for i, _, _ in lineup})
    pos_of = {i: p for lineup in lineups.values() for i, p, _ in lineup}
    val_of = {i: v for lineup in lineups.values() for i, _, v in lineup}
    ratios, edges = ratio_shapes(lid)
    slate = Slate(
        tuple(ids), tuple(pos_of[i] for i in ids),
        tuple(info.get(i, ("", ""))[0] or "" for i in ids), tuple(info.get(i, ("", ""))[1] for i in ids),
        tuple(val_of[i] for i in ids),
        tiers=tuple(tier_of(edges[pos_of[i]], val_of[i]) if pos_of[i] in edges else -1 for i in ids),
    )
    pairs = store.read_table("correlation_pairs").filter(pl.col("league_id") == lid)
    rho: dict[str, dict[tuple[str, str], float]] = {"same_team": {}, "opposing": {}}
    for relation, a, b, r in pairs.select("relation", "role_a", "role_b", "rho").iter_rows():
        rho[relation][(a, b)] = rho[relation][(b, a)] = r
    sched = store.read_table("nfl_schedules", "raw").filter((pl.col("season") == SEASON) & (pl.col("week") == week))
    opponent_of = {**dict(zip(sched["home_team"], sched["away_team"], strict=True)),
                   **dict(zip(sched["away_team"], sched["home_team"], strict=True))}
    corr = correlation_matrix(slate, rho["same_team"], rho["opposing"], opponent_of)
    points = sample_points(slate, corr, ratios, n_sims, SEED)
    col = {i: j for j, i in enumerate(ids)}
    out = {}
    for team, lineup in lineups.items():
        mean, var = kd_of[team]
        kd = mean + math.sqrt(var) * np.random.default_rng(SEED + KD_SEED_OFFSET + team).standard_normal(n_sims)
        out[team] = points[:, [col[i] for i, _, _ in lineup]].sum(axis=1) + kd
    return out


def win_rows(league: dict, rows: pl.DataFrame, teams: pl.DataFrame, skill_of: dict, kd_of: dict) -> pl.DataFrame:
    """One row per side of each matchup: p (app MC), p_normal, won (1, 0, or 0.5 for a tie)."""
    m = store.read_table("matchups", "raw").filter(
        (pl.col("league_id") == league["league_id"]) & pl.col("week").is_in(WEEKS) & pl.col("matchup_id").is_not_null()
    )
    moments = {(r, w): (mu, sd) for r, w, mu, sd in teams.select("roster_id", "week", "mean", "sd").iter_rows()}
    out = []
    for week in WEEKS:
        wm = m.filter(pl.col("week") == week)
        lineups = {int(r): skill_of[(int(r), week)] for r in wm["roster_id"]}
        draws = week_draws(league, rows, week, lineups, {r: kd_of[(r, week)] for r in lineups}, DEFAULT_SIMS)
        for _, g in wm.group_by("matchup_id"):
            if g.height != 2:
                continue
            (a, pa), (b, pb) = g.select("roster_id", "points").rows()
            win_a = float((draws[a] > draws[b]).mean() + 0.5 * (draws[a] == draws[b]).mean())
            (ma, sa), (mb, sb) = moments[(a, week)], moments[(b, week)]
            normal_a = float(norm.cdf((ma - mb) / math.hypot(sa, sb)))
            won_a = 1.0 if pa > pb else 0.0 if pa < pb else 0.5
            out += [
                {"week": week, "side": "a", "p": win_a, "p_normal": normal_a, "won": won_a},
                {"week": week, "side": "b", "p": 1 - win_a, "p_normal": 1 - normal_a, "won": 1 - won_a},
            ]
    return pl.DataFrame(out)


def win_level(w: pl.DataFrame) -> None:
    a = w.filter(pl.col("side") == "a")
    fav = w.filter(pl.col("p") > 0.5)
    brier = lambda col: round(float(((a[col] - a["won"]) ** 2).mean()), 4)  # noqa: E731
    print(f"(c) win probability: {a.height} games; Brier app MC {brier('p')}, normal approx {brier('p_normal')}, "
          f"coin flip 0.25; projected favorite (app) won {fav['won'].mean():.3f} of {fav.height}; "
          f"mean favorite p {fav['p'].mean():.3f}")
    rel = (
        w.with_columns(pl.col("p").cut(PROB_BINS[1:-1], left_closed=True).alias("bin"))
        .group_by("bin")
        .agg(pl.len().alias("sides"), pl.col("p").mean().round(3).alias("mean_p"), pl.col("won").mean().round(3).alias("won"))
        .sort("mean_p")
    )
    print("reliability (both sides of every game, app MC p):")
    print(rel)


def main() -> None:
    rebuild = "--rebuild" in sys.argv
    self_check()
    for league in store.read_table("leagues", "raw").iter_rows(named=True):
        name = league["name"].split()[0]
        rows = player_rows(league, rebuild)
        print(f"\n=== {name}: player-games {rows.height}, scored (played) {rows['actual'].is_not_null().sum()}, "
              f"sources {source_columns(rows)}, weeks {sorted(rows['week'].unique().to_list())}")
        player_level(rows, league["league_id"])
        teams, skill_of, kd_of = team_rows(league, rows)
        team_level(teams)
        win_level(win_rows(league, rows, teams, skill_of, kd_of))
    print("\nThe two leagues score the same games: read them as one test reported twice.")


if __name__ == "__main__":
    main()
