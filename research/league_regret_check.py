"""Test 11: lineup regret across both real leagues, 2026 weeks 8 to 13 (measurement, no ship rule).

Question: for every team-week, how many points did the manager's actual lineup score, how many
would the lineup the app recommends have scored, and how many did the hindsight-best lineup
score? And how often would the app's lineup have changed the result of the matchup?

Rule: report only. No ship rule; nothing in src changes on this result.

Weeks: 8 to 13. Week 14 is not final, and week 7 is left out because its Thursday game (CHI at NE)
kicked off before the first `proj_snapshots` fetch, so the app would see 0 for every player in it
(12 skill starters in that game scored 3 to 28 points with no projection).

Per team-week (matchup_players: the team's whole roster that week, starters and bench):
  actual  points of the skill starters the manager set (is_starter).
  app     the greedy fill the app uses (`sim.lineup.auto_lineup`, each league's skill slots from
          `roster_positions`) on the latest pre-kickoff blend: per player, our last snapshot before
          his team's kickoff (`proj_snapshots`, through `calibrated`) and Sleeper, FFToday (less
          FFTODAY_BIAS) and prop-implied points paired to it as `blend_weight.py` pairs them, blended
          by the production `sim.blend.blend_all` (a Questionable or Doubtful 0 counts as missing),
          then the production injury layer (`sim.injuries.injury_projections`) on the Sleeper
          injury status from the last `sleeper_player_status` snapshot before his kickoff (the
          nflverse game-week report status where no snapshot is that early). Players with no
          projection (bye, no snapshot, no id) count as 0. Scored on their actual points.
  best    hindsight-best skill lineup from the same roster (`sim.lineup.best_actual`).
K and DEF are left out of all three (the app fills them separately). For the matchup result, the
team keeps its actual K and DEF points: app total = actual total - actual skill + app skill, against
the opponent's actual total (matchups).

Reported: mean points per team-week (actual, app, best), the app-minus-actual gain with a t over the
6 weeks (each week's mean over its 20 team-weeks), losses the app's lineup would have flipped to
wins and wins it would have flipped to losses, and the user's own team (`league_teams.is_me`).

Limitations: lineups lock at each player's kickoff, and this uses each player's last snapshot before
his own kickoff, as a manager who reset the lineup before every game would. matchup_players is the
roster as it stood at the end of the week, so a player added after an earlier game, or dropped
mid-week, is placed wrongly. The first-game availability classifier and the outlook layer are not
replayed (no history of either). Sleeper status snapshots start 2026-10-27.

Run from the repo root: uv run python research/league_regret_check.py
"""

import sys
from pathlib import Path

import numpy as np
import polars as pl

sys.path.insert(0, str(Path(__file__).parent))
import blend_weight as bw  # noqa: E402

from fantasy import store  # noqa: E402
from fantasy._scorecard import KEY, _at, _kickoff_frame, _last_before_kickoff, _sleeper_points  # noqa: E402
from fantasy.sim.blend import blend_all  # noqa: E402
from fantasy.sim.calibration import calibrated  # noqa: E402
from fantasy.sim.injuries import InjuryModel, injury_projections  # noqa: E402
from fantasy.sim.league_projections import SLEEPER_ZEROED_STATUSES, _injury_flags  # noqa: E402
from fantasy.sim.lineup import CONSTANT_SLOTS, ActualPlayer, Player, auto_lineup, best_actual, lineup_slots  # noqa: E402

SEASON = 2026
WEEKS = range(8, 14)  # week 14 is not final; week 7 see the docstring
SKILL = ("QB", "RB", "WR", "TE")
pl.Config(tbl_rows=60, tbl_cols=20, tbl_width_chars=200, float_precision=2)


# ---------------------------------------------------------------- projections


def statuses(window: pl.DataFrame, id_map: pl.DataFrame) -> pl.DataFrame:
    """KEY + injury_status at kickoff: the last Sleeper status snapshot before the player's kickoff,
    else the nflverse game-week report status."""
    snaps = (
        store.read_table("sleeper_player_status", "archive")
        .join(id_map, on="sleeper_id")
        .select("gsis_id", _at().alias("_at"), "injury_status")
    )
    sleeper = (
        window.join(snaps, on="gsis_id")
        .filter(pl.col("_at") < pl.col("kickoff"))
        .sort("_at")
        .unique(KEY, keep="last")
        .select(*KEY, pl.col("injury_status").alias("sleeper_status"), pl.lit(True).alias("has_snap"))
    )
    report = (
        store.read_table("nfl_injuries", "raw")
        .filter((pl.col("season") == SEASON) & (pl.col("game_type") == "REG"))
        .unique(["gsis_id", "week"], keep="first")
        .select("gsis_id", "week", pl.col("report_status").alias("report"))
    )
    return (
        window.select(KEY)
        .join(sleeper, on=KEY, how="left")
        .join(report, on=["gsis_id", "week"], how="left")
        .select(
            *KEY,
            pl.when(pl.col("has_snap")).then(pl.col("sleeper_status")).otherwise(pl.col("report"))
            .replace("", None).alias("injury_status"),
            pl.col("has_snap").fill_null(False),
        )
    )


def league_projections(league: dict, id_map: pl.DataFrame, model: InjuryModel) -> pl.DataFrame:
    """KEY + app (the layered pre-kickoff blend), one row per player-game we have a snapshot for."""
    lid = league["league_id"]
    snaps = store.read_table("proj_snapshots", "archive").filter(
        (pl.col("league_id") == lid) & (pl.col("season") == SEASON) & pl.col("week").is_in(list(WEEKS))
    )
    meta = store.read_table("proj_baseline").filter(pl.col("league_id") == lid)
    games = snaps.select(*KEY).unique().join(meta.select(*KEY, "team", "position").unique(KEY), on=KEY, how="left")
    kick = _kickoff_frame(games, store.read_table("nfl_schedules", "raw"))
    window = games.drop_nulls("position").join(kick, on=["season", "week", "team"]).select(*KEY, "position", "kickoff")
    picked = _last_before_kickoff(snaps, window.select(*KEY, "kickoff"))
    ours = calibrated(
        picked.join(window.select(*KEY, "position"), on=KEY).rename({"learned": "projection"})
    ).select(*KEY, "fetched_at", pl.col("projection").alias("ours"))
    sleeper = _sleeper_points(store.read_table("sleeper_proj_snapshots", "archive"), league, id_map, games)
    sources = {"sleeper": bw.paired_sleeper(ours, sleeper, window).drop("pair_gap_min")}
    for name, frame in bw.outside_points(league, games).items():
        sources[name] = bw.paired_sleeper(ours, frame, window, name).drop("pair_gap_min")
    props = bw.props_points(league, games)
    if props is not None:
        sources["props"] = bw.paired_sleeper(ours, props, window, "props").drop("pair_gap_min")
    status = statuses(window, id_map)
    print(f"  sources {sorted(sources)}; rows {ours.height}; with each source "
          f"{ {k: v.height for k, v in sources.items()} }; Sleeper status snapshot before kickoff "
          f"{status['has_snap'].mean():.2f} of rows")
    parts = []
    for (week,), mine in ours.group_by("week"):
        st = status.filter((pl.col("week") == week) & pl.col("injury_status").is_not_null())
        zeroed = frozenset(st.filter(pl.col("injury_status").is_in(list(SLEEPER_ZEROED_STATUSES)))["gsis_id"])
        others = {
            name: f.filter(pl.col("week") == week).select("gsis_id", "week", pl.col(name).alias("other"))
            for name, f in sources.items()
        }
        blended = blend_all(mine.select("gsis_id", "week", pl.col("ours").alias("projection")), others, "gsis_id", zeroed)
        flags = _injury_flags(st.select("gsis_id", "injury_status"), int(week), None)
        layered = injury_projections(blended, flags, model, int(week))
        parts.append(layered.select(pl.lit(lid).alias("league_id"), "gsis_id", pl.lit(SEASON).alias("season"), "week",
                                    pl.col("projection").alias("app")))
    return pl.concat(parts)


def all_projections() -> pl.DataFrame:
    id_map = store.read_table("id_map").select("sleeper_id", pl.col("gsis_id").str.strip_chars()).drop_nulls()
    model = InjuryModel(store.read_table("injury_effects"))
    frames = []
    for league in store.read_table("leagues", "raw").iter_rows(named=True):
        print(f"building projections: {league['name'].strip()}")
        frames.append(league_projections(league, id_map, model))
    return pl.concat(frames)


# ---------------------------------------------------------------- lineups


def team_weeks(proj: pl.DataFrame) -> pl.DataFrame:
    """One row per league, week, roster: actual, app and best skill points."""
    players = store.read_table("sleeper_players", "raw").select(
        "sleeper_id", "position", pl.col("fantasy_positions"), pl.col("gsis_id").str.strip_chars().alias("_g")
    )
    id_map = store.read_table("id_map").select("sleeper_id", pl.col("gsis_id").str.strip_chars()).drop_nulls()
    roster = (
        store.read_table("matchup_players", "raw")
        .filter(pl.col("week").is_in(list(WEEKS)))
        .join(players, on="sleeper_id", how="left")
        .join(id_map, on="sleeper_id", how="left")
        .with_columns(pl.coalesce("gsis_id", "_g").alias("gsis_id"), pl.lit(SEASON).alias("season"))
        .join(proj, on=KEY, how="left")
    )
    unknown = roster.filter(pl.col("position").is_null() & pl.col("is_starter"))
    assert unknown.is_empty(), f"starters with no position: {unknown}"
    skill = roster.filter(pl.col("position").is_in(SKILL))
    print(f"skill roster rows {skill.height}; with a projection {skill['app'].is_not_null().mean():.3f}; "
          f"skill starters with a projection {skill.filter('is_starter')['app'].is_not_null().mean():.3f}")
    zero = skill.filter(pl.col("is_starter") & (pl.col("points") == 0))
    print(f"skill starters who scored 0: {zero.height}; of them with an app projection under 0.5 "
          f"(bye, Out, no snapshot): {int((zero['app'].fill_null(0.0) < 0.5).sum())}")
    slots = {r["league_id"]: r["roster_positions"] for r in store.read_table("leagues", "raw").iter_rows(named=True)}
    rows = []
    for (lid, week, rid), g in skill.group_by("league_id", "week", "roster_id"):
        skill_slots = lineup_slots(slots[lid])
        pool = [Player(s, p, v if v is not None else 0.0) for s, p, v in g.select("sleeper_id", "position", "app").iter_rows()]
        pts = dict(zip(g["sleeper_id"], g["points"], strict=True))
        chosen = auto_lineup(pool, skill_slots).players
        actual_players = [
            ActualPlayer(s, tuple(p for p in (fp or [pos]) if p in SKILL) or (pos,), pts[s])
            for s, pos, fp in g.select("sleeper_id", "position", "fantasy_positions").iter_rows()
        ]
        rows.append({
            "league_id": lid, "week": week, "roster_id": rid,
            "actual": float(g.filter("is_starter")["points"].sum()),
            "app": sum(pts[s] for s in chosen),
            "best": best_actual(actual_players, [s for s in slots[lid] if s not in CONSTANT_SLOTS]),
        })
    out = pl.DataFrame(rows)
    bad = out.filter(pl.col("best") < pl.col("actual") - 1e-6)
    assert bad.is_empty(), f"hindsight best below actual: {bad}"
    return out


def with_results(tw: pl.DataFrame) -> pl.DataFrame:
    """Adds total (actual team score), opp (opponent's actual score), app_total."""
    m = store.read_table("matchups", "raw").filter(pl.col("week").is_in(list(WEEKS)))
    opp = m.join(m, on=["league_id", "week", "matchup_id"], suffix="_o").filter(pl.col("roster_id") != pl.col("roster_id_o"))
    return tw.join(
        opp.select("league_id", "week", "roster_id", pl.col("points").alias("total"), pl.col("points_o").alias("opp")),
        on=["league_id", "week", "roster_id"],
    ).with_columns(app_total=pl.col("total") - pl.col("actual") + pl.col("app"))


def weekly_t(frame: pl.DataFrame, col: str) -> tuple[float, int]:
    x = frame.group_by("week").agg(pl.col(col).mean())[col].to_numpy()
    return (float(x.mean() / (x.std(ddof=1) / np.sqrt(len(x)))) if len(x) > 1 and x.std(ddof=1) > 0 else float("nan"), len(x))


def summary(tw: pl.DataFrame, label: str) -> dict:
    d = tw.with_columns(gain=pl.col("app") - pl.col("actual"))
    t, weeks = weekly_t(d, "gain")
    won, lost = pl.col("total") > pl.col("opp"), pl.col("total") < pl.col("opp")
    return {
        "group": label, "team_weeks": d.height, "weeks": weeks,
        "actual": d["actual"].mean(), "app": d["app"].mean(), "best": d["best"].mean(),
        "app_minus_actual": d["gain"].mean(), "t_weekly": round(t, 2),
        "app_better": int((d["gain"] > 0).sum()), "app_worse": int((d["gain"] < 0).sum()),
        "regret_actual": (d["best"] - d["actual"]).mean(), "regret_app": (d["best"] - d["app"]).mean(),
        "L_to_W": int(d.filter(lost & (pl.col("app_total") > pl.col("opp"))).height),
        "W_to_L": int(d.filter(won & (pl.col("app_total") < pl.col("opp"))).height),
        "losses": int(d.filter(lost).height),
    }


def self_check() -> None:
    """The app gain and flip counts on a two-team toy."""
    toy = pl.DataFrame({
        "league_id": ["a"] * 4, "week": [1, 1, 2, 2], "roster_id": [1, 2, 1, 2],
        "actual": [50.0, 60.0, 70.0, 40.0], "app": [65.0, 60.0, 60.0, 40.0], "best": [70.0, 60.0, 75.0, 45.0],
        "total": [80.0, 90.0, 100.0, 95.0], "opp": [90.0, 80.0, 95.0, 100.0],
    }).with_columns(app_total=pl.col("total") - pl.col("actual") + pl.col("app"))
    s = summary(toy, "toy")
    assert s["L_to_W"] == 1 and s["W_to_L"] == 1 and abs(s["app_minus_actual"] - 1.25) < 1e-9, s
    print("self-check passed: gain 1.25, one loss flipped to a win, one win to a loss")


def main() -> None:
    self_check()
    tw = with_results(team_weeks(all_projections()))
    teams = store.read_table("league_teams", "raw")
    names = {r["league_id"]: r["name"].split()[0] for r in store.read_table("leagues", "raw").iter_rows(named=True)}
    tw = tw.join(teams.select("league_id", "roster_id", "team_name", "is_me"), on=["league_id", "roster_id"])
    rows = [summary(tw, "ALL")]
    rows += [summary(g, names[lid]) for (lid,), g in tw.group_by("league_id", maintain_order=True)]
    rows += [summary(g, f"{names[lid]} me ({g['team_name'][0]})") for (lid,), g in tw.filter("is_me").group_by("league_id")]
    print("\nPoints per team-week, skill slots only (K and DEF left out), 2026 weeks 8 to 13:")
    print(pl.DataFrame(rows))
    print("\nThe user's teams by week (app - actual; result with the app's lineup against the real opponent):")
    print(tw.filter("is_me").with_columns(
        league=pl.col("league_id").replace_strict(names), gain=pl.col("app") - pl.col("actual"),
        result=pl.when(pl.col("total") > pl.col("opp")).then(pl.lit("W")).otherwise(pl.lit("L")),
        app_result=pl.when(pl.col("app_total") > pl.col("opp")).then(pl.lit("W")).otherwise(pl.lit("L")),
    ).select("league", "week", "actual", "app", "best", "gain", "total", "opp", "result", "app_result").sort("league", "week"))
    print("\nBy week, all teams (mean app - actual):")
    print(tw.group_by("week").agg(pl.len().alias("n"), (pl.col("app") - pl.col("actual")).mean().alias("gain"),
                                  (pl.col("best") - pl.col("actual")).mean().alias("regret_actual")).sort("week"))


if __name__ == "__main__":
    main()
