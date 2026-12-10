"""Do clinched or eliminated teams' players miss the learned projection in weeks 15 to 18? Do
clinched teams rest starters in the last two weeks?

Question. In NFL weeks 15 to 18 (regular season), do QB, RB, WR and TE player-games on teams
that have clinched, or have been eliminated, score differently from the walk-forward learned
projection (`proj_learned`) than players on contending teams? And do starters on clinched teams
play less (snap share, play rate) in the season's last two weeks than earlier?

Team status entering week w, from `nfl_schedules` results of weeks before w (a tie counts half a
win; max = wins plus games left). Both rules are sufficient conditions, so they undercount:
- eliminated: a division rival already has more wins than the team's max, and at least N_PLAYOFF
  other conference teams already have more wins than the team's max (7 seeds, 6 in 2019).
  Ignores tiebreakers and the games those teams still play against each other.
- clinched: wins above every division rival's max (division clinched), or at most N_WILDCARD
  other conference teams can still reach the team's wins (playoff spot clinched). Ties count
  against the team. Says nothing about a locked seed below #1.
- contending: neither.

Rows: as `residual_slices.py`: has_history and projection above MIN_PROJECTION, joined to
`player_points` (games with a stat line), QB/RB/WR/TE, regular-season weeks 15 to 18, seasons
2019 to 2025 (2019 and 2020 are leave-one-season-out, 2021 on walk-forward). The two leagues
share player-games: one test, both reported.

Measure. Residual = points minus projection. OLS of residual on status dummies (contending is
the base), t clustered by team-week. Snaps: starters (QB/RB/WR/TE averaging at least
STARTER_PCT of offensive snaps in weeks 1 to 14 over at least STARTER_GAMES games for one team)
in the season's last two weeks: play rate and offensive share against their weeks 1 to 14.

Ship rule (written before the run, not changed after): an adjustment ships only if
(a) a status effect (status minus contending, weeks 15 to 18) has |t| >= 2 in both leagues,
(b) it keeps its sign in both halves of the seasons (2019-2022 and 2023-2025), and
(c) a per-status offset (status mean residual minus contending mean residual), fit on earlier
    seasons and scored walk-forward on 2021 to 2025, lowers weeks 15 to 18 RMSE (paired
    per-week t reported).
Secondary, not part of the rule: the same offset fit separately for weeks 15-17 and week 18.

Run from the repo root: uv run python research/late_season_check.py
"""

import numpy as np
import polars as pl

from fantasy import store
from fantasy.stages.learn.baseline import MIN_PROJECTION

POSITIONS = ["QB", "RB", "WR", "TE"]
KEY = ["league_id", "gsis_id", "season", "week"]
FIRST_SEASON, LAST_SEASON = 2019, 2025
FIRST_WEEK = 15
FIRST_TEST_SEASON = 2021
HALVES = {"2019-2022": range(2019, 2023), "2023-2025": range(2023, 2026)}
BASELINE_LAST_WEEK = 14
STARTER_PCT = 0.6
STARTER_GAMES = 6
STATUSES = ["contending", "clinched", "eliminated"]
DIVISIONS = {
    "AFC East": ["BUF", "MIA", "NE", "NYJ"],
    "AFC North": ["BAL", "CIN", "CLE", "PIT"],
    "AFC South": ["HOU", "IND", "JAX", "TEN"],
    "AFC West": ["DEN", "KC", "LV", "OAK", "LAC"],
    "NFC East": ["DAL", "NYG", "PHI", "WAS"],
    "NFC North": ["CHI", "DET", "GB", "MIN"],
    "NFC South": ["ATL", "CAR", "NO", "TB"],
    "NFC West": ["ARI", "LA", "SF", "SEA"],
}
DIVISION_OF = {team: div for div, teams in DIVISIONS.items() for team in teams}


def seeds(season: int) -> tuple[int, int]:
    """(playoff teams, wild cards) per conference."""
    return (6, 2) if season <= 2019 else (7, 3)


def team_status() -> pl.DataFrame:
    """season, week, team, status, last_week (the season's final regular-season week)."""
    games = store.read_table("nfl_schedules", "raw").filter(
        (pl.col("game_type") == "REG") & pl.col("season").is_between(FIRST_SEASON, LAST_SEASON)
    )
    sides = pl.concat(
        [
            games.select("season", "week", pl.col(f"{a}_team").alias("team"),
                         pl.col(f"{a}_score").alias("pf"), pl.col(f"{b}_score").alias("pa"))
            for a, b in (("home", "away"), ("away", "home"))
        ]
    ).with_columns(
        pl.when(pl.col("pf") > pl.col("pa")).then(1.0).when(pl.col("pf") == pl.col("pa")).then(0.5).otherwise(0.0)
        .alias("win")
    )
    rows = []
    for (season,), part in sides.group_by("season"):
        n_playoff, n_wildcard = seeds(season)
        last_week = part["week"].max()
        for week in range(FIRST_WEEK, last_week + 1):
            done = part.filter(pl.col("week") < week).group_by("team").agg(pl.col("win").sum().alias("w"))
            left = part.filter(pl.col("week") >= week).group_by("team").agg(pl.len().alias("left"))
            table = done.join(left, on="team", how="full", coalesce=True).fill_null(0)
            wins = dict(zip(table["team"], table["w"], strict=True))
            most = {t: wins[t] + g for t, g in zip(table["team"], table["left"], strict=True)}
            for team in wins:
                div = DIVISION_OF[team]
                rivals = [t for t in wins if t != team and DIVISION_OF[t] == div]
                conf = [t for t in wins if t != team and DIVISION_OF[t][:3] == div[:3]]
                out = any(wins[r] > most[team] for r in rivals) and (
                    sum(wins[o] > most[team] for o in conf) >= n_playoff
                )
                won_div = all(wins[team] > most[r] for r in rivals)
                spot = sum(most[o] >= wins[team] for o in conf) <= n_wildcard
                status = "eliminated" if out else "clinched" if (won_div or spot) else "contending"
                rows.append((season, week, team, status, last_week))
    return pl.DataFrame(rows, schema=["season", "week", "team", "status", "last_week"], orient="row")


def self_check() -> None:
    """Known cases: 2019 BAL clinched (division, week 16); 2023 NE out by week 15."""
    status = team_status()
    get = lambda s, w, t: status.filter((pl.col("season") == s) & (pl.col("week") == w) & (pl.col("team") == t))["status"][0]  # noqa: E731
    assert get(2019, 16, "BAL") == "clinched", get(2019, 16, "BAL")
    assert get(2023, 16, "NE") == "eliminated", get(2023, 16, "NE")
    assert get(2023, 15, "KC") != "eliminated"


def cluster_ols(y: np.ndarray, x: np.ndarray, groups: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """OLS coefficients and cluster-robust t (CR1)."""
    n, k = x.shape
    bread = np.linalg.inv(x.T @ x)
    beta = bread @ x.T @ y
    u = y - x @ beta
    _, idx = np.unique(groups, return_inverse=True)
    scores = np.zeros((idx.max() + 1, k))
    np.add.at(scores, idx, x * u[:, None])
    g = scores.shape[0]
    cov = bread @ (scores.T @ scores) @ bread * g / (g - 1) * (n - 1) / (n - k)
    return beta, beta / np.sqrt(np.diag(cov))


def status_effects(frame: pl.DataFrame) -> dict[str, tuple[float, float]]:
    """status -> (effect vs contending, t clustered by team-week)."""
    x = np.column_stack([np.ones(frame.height)] + [(frame["status"] == s).to_numpy() * 1.0 for s in STATUSES[1:]])
    groups = (frame["season"].cast(pl.Utf8) + "-" + frame["week"].cast(pl.Utf8) + "-" + frame["team"]).to_numpy()
    beta, t = cluster_ols(frame["resid"].to_numpy(), x, groups)
    return {s: (beta[i + 1], t[i + 1]) for i, s in enumerate(STATUSES[1:])}


def build_rows(status: pl.DataFrame) -> pl.DataFrame:
    proj = store.read_table("proj_learned", "derived").filter(
        ~pl.col("is_future") & pl.col("has_history") & (pl.col("projection") > MIN_PROJECTION)
        & pl.col("position").is_in(POSITIONS) & pl.col("season").is_between(FIRST_SEASON, LAST_SEASON)
        & (pl.col("week") >= FIRST_WEEK)
    ).select(*KEY, "position", "projection")
    points = store.read_table("player_points").filter(pl.col("season_type") == "REG").select(*KEY, "team", "points")
    with_stat = proj.join(points, on=KEY, how="left")
    played_share = with_stat.filter(pl.col("league_id") == with_stat["league_id"][0])
    print(f"Projection rows weeks {FIRST_WEEK}+ (one league) with no stat line: "
          f"{played_share['points'].is_null().sum()} of {played_share.height} (left out, as in residual_slices)")
    return (
        with_stat.drop_nulls("points")
        .join(status, on=["season", "week", "team"], how="inner")
        .with_columns(
            (pl.col("points") - pl.col("projection")).alias("resid"),
            pl.when(pl.col("week") == 18).then(pl.lit("18")).otherwise(pl.lit("15-17")).alias("wk_group"),
        )
    )


def print_effects(rows: pl.DataFrame, names: dict[str, str]) -> dict[str, dict[str, tuple[float, float]]]:
    out = {}
    for league_id, name in names.items():
        part = rows.filter(pl.col("league_id") == league_id)
        print(f"\n===== {name}: {part.height} rows")
        print(part.group_by("status").agg(
            pl.len().alias("n"), pl.col("projection").mean().round(2).alias("proj"),
            pl.col("points").mean().round(2).alias("pts"), pl.col("resid").mean().round(3).alias("mean_resid"),
        ).sort("status"))
        for label, sub in [("weeks 15-18", part), ("weeks 15-17", part.filter(pl.col("wk_group") == "15-17")),
                           ("week 18", part.filter(pl.col("wk_group") == "18"))]:
            eff = status_effects(sub)
            counts = dict(sub.group_by("status").len().iter_rows())
            print(f"  {label:12s} " + "  ".join(
                f"{s}: n {counts.get(s, 0)}, effect {e:+.3f} (t {t:+.2f})" for s, (e, t) in eff.items()))
            if label == "weeks 15-18":
                out[name] = {"all": eff}
        for half, seasons in HALVES.items():
            eff = status_effects(part.filter(pl.col("season").is_in(list(seasons))))
            out[name][half] = eff
            print(f"  half {half}: " + "  ".join(f"{s}: {e:+.3f} (t {t:+.2f})" for s, (e, t) in eff.items()))
    return out


def offsets(train: pl.DataFrame, by: list[str]) -> pl.DataFrame:
    """Per-status mean residual minus the contending mean (within each `by` group)."""
    means = train.group_by(*by, "status").agg(pl.col("resid").mean().alias("m"))
    base = means.filter(pl.col("status") == "contending").select(*by, pl.col("m").alias("base"))
    return means.join(base, on=by, how="left").select(*by, "status", (pl.col("m") - pl.col("base")).alias("offset"))


def walk_forward(part: pl.DataFrame, by: list[str]) -> pl.DataFrame:
    scored = []
    for season in range(FIRST_TEST_SEASON, LAST_SEASON + 1):
        fit = offsets(part.filter(pl.col("season") < season), by)
        test = part.filter(pl.col("season") == season).join(fit, on=[*by, "status"], how="left")
        scored.append(test.with_columns(pl.col("offset").fill_null(0.0)))
    return pl.concat(scored).with_columns(
        (pl.col("resid") ** 2).alias("se_base"), ((pl.col("resid") - pl.col("offset")) ** 2).alias("se_adj"),
    )


def rmse_report(scored: pl.DataFrame, label: str) -> float:
    base, adj = np.sqrt(scored["se_base"].mean()), np.sqrt(scored["se_adj"].mean())
    weekly = scored.group_by("season", "week").agg((pl.col("se_adj") - pl.col("se_base")).mean().alias("d"))["d"].to_numpy()
    t = weekly.mean() / (weekly.std(ddof=1) / np.sqrt(len(weekly)))
    print(f"  {label:28s} n {scored.height}: RMSE {base:.4f} -> {adj:.4f} ({(adj / base - 1) * 100:+.3f}%), "
          f"paired per-week t {t:+.2f} over {len(weekly)} weeks")
    return adj - base


def snap_check(status: pl.DataFrame) -> None:
    snaps = store.read_table("nfl_snaps", "raw").filter(
        pl.col("position").is_in(POSITIONS) & pl.col("season").is_between(FIRST_SEASON, LAST_SEASON)
        & (pl.col("week") <= 18) & (pl.col("offense_snaps") > 0)
    ).select("pfr_player_id", "position", "team", "season", "week", "offense_pct")
    team_weeks = store.read_table("nfl_schedules", "raw").filter(pl.col("game_type") == "REG")
    team_weeks = pl.concat([team_weeks.select("season", "week", pl.col(f"{s}_team").alias("team")) for s in ("home", "away")])
    early = snaps.filter(pl.col("week") <= BASELINE_LAST_WEEK)
    team_games = team_weeks.filter(pl.col("week") <= BASELINE_LAST_WEEK).group_by("season", "team").agg(pl.len().alias("tg"))
    starters = (
        early.group_by("pfr_player_id", "position", "season", "team")
        .agg(pl.len().alias("g"), pl.col("offense_pct").mean().alias("base_pct"))
        .filter((pl.col("g") >= STARTER_GAMES) & (pl.col("base_pct") >= STARTER_PCT))
        .join(team_games, on=["season", "team"]).with_columns((pl.col("g") / pl.col("tg")).alias("base_play"))
    )
    last = status.filter(pl.col("week") >= pl.col("last_week") - 1).with_columns(
        pl.when(pl.col("week") == pl.col("last_week")).then(pl.lit("final week")).otherwise(pl.lit("next to last")).alias("which")
    ).join(team_weeks, on=["season", "week", "team"], how="semi")  # drop byes
    frame = (
        starters.join(last, on=["season", "team"])
        .join(snaps.select("pfr_player_id", "season", "week", "team", "offense_pct"),
              on=["pfr_player_id", "season", "week", "team"], how="left")
        .with_columns(
            pl.col("offense_pct").is_not_null().cast(pl.Float64).alias("played"),
            pl.col("offense_pct").fill_null(0.0).alias("pct0"),
        )
        .with_columns((pl.col("played") - pl.col("base_play")).alias("d_play"),
                      (pl.col("pct0") - pl.col("base_pct")).alias("d_pct0"))
    )
    print(f"\n===== Starter snaps, last two regular-season weeks (16-17 in 2019-2020, 17-18 after); "
          f"starters: >= {STARTER_PCT:.0%} of snaps over >= {STARTER_GAMES} games, weeks 1-{BASELINE_LAST_WEEK}")
    for which in ["next to last", "final week"]:
        sub = frame.filter(pl.col("which") == which)
        print(f"\n-- {which}")
        print(sub.group_by("status").agg(
            pl.len().alias("n"), pl.col("base_play").mean().round(3).alias("play_wk1_14"),
            pl.col("played").mean().round(3).alias("play_now"),
            pl.col("base_pct").mean().round(3).alias("pct_wk1_14"),
            pl.col("offense_pct").mean().round(3).alias("pct_now_if_played"),
            pl.col("pct0").mean().round(3).alias("pct_now_0_if_out"),
        ).sort("status"))
        groups = (sub["season"].cast(pl.Utf8) + "-" + sub["team"]).to_numpy()
        x = np.column_stack([np.ones(sub.height)] + [(sub["status"] == s).to_numpy() * 1.0 for s in STATUSES[1:]])
        for col in ["d_play", "d_pct0"]:
            beta, t = cluster_ols(sub[col].to_numpy(), x, groups)
            print(f"  change vs wk 1-14, {col}: contending {beta[0]:+.3f}; "
                  + "  ".join(f"{s} minus contending {beta[i + 1]:+.3f} (t {t[i + 1]:+.2f})" for i, s in enumerate(STATUSES[1:])))


def main() -> None:
    self_check()
    status = team_status()
    print("Team-weeks by status (weeks 15+):")
    print(status.group_by("season").agg([(pl.col("status") == s).sum().alias(s) for s in STATUSES]).sort("season"))
    rows = build_rows(status)
    leagues = store.read_table("leagues", "raw")
    names = dict(zip(leagues["league_id"].to_list(), leagues["league_key"].to_list(), strict=True))
    effects = print_effects(rows, names)

    print("\n===== Ship rule")
    passing = []
    for s in STATUSES[1:]:
        a = all(abs(effects[n]["all"][s][1]) >= 2 for n in names.values())
        signs = {np.sign(effects[n][h][s][0]) for n in names.values() for h in HALVES} | {
            np.sign(effects[n]["all"][s][0]) for n in names.values()}
        b = len(signs) == 1
        print(f"  {s}: (a) |t| >= 2 in both leagues: {a}; (b) same sign in both halves, both leagues: {b}")
        passing.append(a and b)

    print(f"\n===== Walk-forward per-status offset, fit on earlier seasons, scored {FIRST_TEST_SEASON}-{LAST_SEASON}")
    c = True
    for league_id, name in names.items():
        part = rows.filter(pl.col("league_id") == league_id)
        print(f"-- {name}")
        part = part.with_columns(pl.lit(1).alias("all"))
        scored = walk_forward(part, ["all"])
        c &= rmse_report(scored, "primary, weeks 15-18") < 0
        rmse_report(scored.filter(pl.col("wk_group") == "15-17"), "  of which weeks 15-17")
        rmse_report(scored.filter(pl.col("wk_group") == "18"), "  of which week 18")
        last_fit = offsets(part.filter(pl.col("season") < LAST_SEASON), ["all"]).filter(pl.col("status") != "contending")
        print("    offsets fit on 2019-2024 (used for 2025): "
              + ", ".join(f"{r['status']} {r['offset']:+.3f}" for r in last_fit.iter_rows(named=True)))
        sec = walk_forward(part, ["wk_group"])
        rmse_report(sec, "secondary, by 15-17 / 18")
    print(f"  (c) lowers weeks 15-18 RMSE in both leagues: {c}")
    print(f"\nVerdict: {'SHIP' if any(passing) and c else 'REJECT'} "
          f"(a and b pass for: {[s for s, p in zip(STATUSES[1:], passing) if p] or 'none'})")

    snap_check(status)


if __name__ == "__main__":
    main()
