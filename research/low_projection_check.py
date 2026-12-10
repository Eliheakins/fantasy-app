"""Why does the live projection run low since the stat-line model went live? (decisions 2026-12-10, item 12)

Step 1, diagnosis (report only). Clean rows: per player-game the last `proj_snapshots` row fetched
before kickoff (`learned` = q * E, the stat-line model on from week 8), 2026 weeks 8 to 13. Two
row sets: "points rows" (games with a `player_points` row, the set `stat_line_live_check.py` scored
through `blend_weight.league_rows`) and "all played" (plus 0 for a final game with offensive snaps
and no `player_points` row, the scorecard's `with_zero_point_games` and the model standard's row
set).

q and E are not archived per snapshot. q is reconstructed as live would have made it: for each
week w the stat-line classifier (`stages/stat_line.py`, same features and seeds) is fit on every
played game from 2019 to the week before w and scores week w (`q_live`). E = snapshot / q_live.
s = 1 when the game has a stat line (`stat_line.played_rows`). The bias then splits exactly:
    q * E - y = (q - s) * E  +  s * (E - y)        (y = 0 when s = 0)
               [q part]       [E part]
Also with the walk-forward q of the `stat_line` table (`q_wf`, model fit on 2019 to 2025), and
for context the walk-forward `proj_learned` past rows of 2024, 2025 and 2026 (q_wf, E = proj / q_wf)
on every played game. Tiers cut on the projection: <=3, 3-6, 6-10, >10. Healthy = no injury
report status (nflverse report, as in the live check).

Step 1 result (2026-12-10, before step 2 was written): the live check's rows are all stat-line
games (1,610 and 1,611 of 1,610 and 1,611 have s = 1): `blend_weight.league_rows` takes team and
position from `proj_baseline` past rows, which exist only for stat-line games, so every played game
without a stat line drops out, and q * E is scored against a row set where s = 1 by selection. On
all played games q is calibrated and neither part is off; see the printed tables.

Step 2, pre-registered test (written after step 1's output and before step 2 was run; not changed
after). Step 1 found no failing component on the model standard's row set, so the candidate goes
on the final projection: proj' = max(0, proj + d[tier]), tier cut on proj (<=3, 3-6, 6-10, >10),
d[tier] = mean(y - proj) over that tier's rows in every earlier clean 2026 week from week 8
(refit each week). Scored walk-forward on weeks 9 to 13, on all played snapshot games (every
status, snap-only zeros included), against the unshifted projection. Rule: ship only if
played-game RMSE improves in BOTH leagues and the paired per-week t of (candidate - current)
squared error is <= -2.776 (5 weeks, df 4, two-sided 5%) in both. Reported, not decisive: bias
after the shift; the same rows restricted to healthy players; and the live check's stat-line-only
rows.

Run from the repo root: uv run python research/low_projection_check.py
Writes nothing under data/.
"""

import numpy as np
import polars as pl

from fantasy import store
from fantasy._scorecard import _kickoff_frame, _last_before_kickoff
from fantasy.sim.expected import expected_frame
from fantasy.stages import stat_line
from fantasy.stages.project import FIRST_PROJECTED_SEASON

SEASON = 2026
FIRST_CLEAN_WEEK = 8  # the stat-line model's first refresh was before week 8's games
LAST_FINAL_WEEK = 13
TIERS = [3.0, 6.0, 10.0]
TIER_LABELS = ["<=3", "3-6", "6-10", ">10"]
KEY = ["gsis_id", "season", "week"]
LKEY = ["league_id", *KEY]
pl.Config(tbl_rows=60, tbl_cols=20, tbl_width_chars=220, float_precision=3)


# ---------- inputs ----------


def load() -> dict[str, pl.DataFrame]:
    pts = store.read_table("player_points")
    opp = store.read_table("nfl_ff_opportunity", "raw")
    snaps = store.read_table("nfl_snaps", "raw")
    stats = store.read_table("nfl_player_stats", "raw")
    leagues = store.read_table("leagues", "raw")
    exp = expected_frame(opp, pts, leagues)
    played = stat_line.played_rows(pts, exp, snaps, opp)
    return {
        "pts": pts, "opp": opp, "snaps": snaps, "stats": stats, "leagues": leagues, "exp": exp,
        "played": played, "depth": store.read_table("nfl_depth", "raw"),
    }  # fmt: skip


def live_q(d: dict[str, pl.DataFrame]) -> pl.DataFrame:
    """KEY, q_live for 2026 weeks FIRST_CLEAN_WEEK..LAST_FINAL_WEEK: each week scored by a
    classifier fit on every played game from FIRST_PROJECTED_SEASON before that week, as the
    refresh before the week's games would have fit it."""
    history = stat_line.history_table(d["played"], stat_line.usage_frame(d["opp"], d["snaps"], d["stats"]))
    feats = stat_line.features(d["played"], history, d["depth"]).filter(
        pl.col("season") >= FIRST_PROJECTED_SEASON
    )
    parts = []
    for week in range(FIRST_CLEAN_WEEK, LAST_FINAL_WEEK + 1):
        before = (pl.col("season") < SEASON) | ((pl.col("season") == SEASON) & (pl.col("week") < week))
        train = feats.filter(before)
        test = feats.filter((pl.col("season") == SEASON) & (pl.col("week") == week))
        parts.append(test.select(KEY).with_columns(pl.Series("q_live", stat_line.fit_predict(train, test))))
    return pl.concat(parts)


def status_frame() -> pl.DataFrame:
    return (
        store.read_table("nfl_injuries", "raw")
        .filter(pl.col("game_type") == "REG")
        .select("gsis_id", "season", "week", pl.col("report_status").alias("status"))
        .unique(KEY, keep="first")
    )


def clean_rows(league_id: str, d: dict[str, pl.DataFrame], q: pl.DataFrame) -> pl.DataFrame:
    """Snapshot rows of played, final 2026 games: LKEY, position, proj (latest pre-kickoff
    learned), y, s, has_row, q_live, q_wf, status."""
    snaps = store.read_table("proj_snapshots", "archive").filter(
        (pl.col("league_id") == league_id)
        & (pl.col("season") == SEASON)
        & pl.col("week").is_between(FIRST_CLEAN_WEEK, LAST_FINAL_WEEK)
    )
    played = d["played"].filter(pl.col("season") == SEASON)
    games = snaps.select(LKEY).unique().join(played.select(*KEY, "team", "position", "statline"), on=KEY)
    kick = _kickoff_frame(games, store.read_table("nfl_schedules", "raw"))
    window = games.join(kick, on=["season", "week", "team"]).select(*LKEY, "kickoff")
    picked = _last_before_kickoff(snaps, window).select(*LKEY, pl.col("learned").alias("proj"))
    pts = d["pts"].filter(pl.col("league_id") == league_id).select(*LKEY, "points")
    final = store.read_table("team_games").filter(pl.col("points_for").is_not_null()).select("season", "week", "team")
    wf = store.read_table("stat_line", "derived").select(*KEY, pl.col("q").alias("q_wf"))
    return (
        games.join(final, on=["season", "week", "team"], how="semi")
        .join(picked, on=LKEY)
        .join(pts, on=LKEY, how="left")
        .join(q, on=KEY, how="left")
        .join(wf, on=KEY, how="left")
        .join(status_frame(), on=KEY, how="left")
        .with_columns(
            pl.col("points").is_not_null().alias("has_row"),
            pl.col("points").fill_null(0.0).alias("y"),
            pl.col("statline").alias("s"),
            pl.col("status").fill_null("none"),
        )
        .drop("points", "statline")
    )


def walk_forward_rows(league_id: str, d: dict[str, pl.DataFrame], seasons: list[int]) -> pl.DataFrame:
    """Past proj_learned rows (q_wf * E_wf) on every played game: LKEY, position, proj, y, s, q_wf."""
    learned = store.read_table("proj_learned").filter(
        (pl.col("league_id") == league_id) & ~pl.col("is_future") & pl.col("season").is_in(seasons)
    )
    wf = store.read_table("stat_line", "derived").select(*KEY, pl.col("q").alias("q_wf"))
    pts = d["pts"].filter(pl.col("league_id") == league_id).select(*LKEY, "points")
    return (
        learned.select(*LKEY, pl.col("projection").alias("proj"))
        .join(d["played"].select(*KEY, "position", pl.col("statline").alias("s")), on=KEY)
        .join(wf, on=KEY)
        .join(pts, on=LKEY, how="left")
        .with_columns(pl.col("points").fill_null(0.0).alias("y"), pl.lit("none").alias("status"))
        .drop("points")
    )


# ---------- the split ----------


def with_split(rows: pl.DataFrame, q: str) -> pl.DataFrame:
    """Adds tier, E (= proj / q), err (proj - y), q_part ((q - s) * E), e_part (s * (E - y))."""
    e = pl.col("proj") / pl.col(q)
    return rows.with_columns(
        pl.col("proj").cut(TIERS, left_closed=False, labels=TIER_LABELS).cast(pl.String).alias("tier"),
        e.alias("E"),
        (pl.col("proj") - pl.col("y")).alias("err"),
        ((pl.col(q) - pl.col("s")) * e).alias("q_part"),
        (pl.col("s") * (e - pl.col("y"))).alias("e_part"),
        pl.col(q).alias("q"),
    )


def week_t(frame: pl.DataFrame, col: str, by: str = "week") -> float:
    per = frame.group_by(by).agg(pl.col(col).mean())[col].to_numpy()
    if len(per) < 2 or per.std(ddof=1) == 0:
        return float("nan")
    return float(per.mean() / (per.std(ddof=1) / np.sqrt(len(per))))


def split_table(rows: pl.DataFrame, by: str, week_col: str = "week") -> pl.DataFrame:
    out = []
    for key, g in rows.group_by(by, maintain_order=True):
        statline = g.filter(pl.col("s") == 1.0)
        out.append(
            {
                by: key[0],
                "n": g.height,
                "bias": float(g["err"].mean()),
                "t_bias": week_t(g, "err", week_col),
                "q_part": float(g["q_part"].mean()),
                "t_q": week_t(g, "q_part", week_col),
                "e_part": float(g["e_part"].mean()),
                "t_e": week_t(g, "e_part", week_col),
                "mean_q": float(g["q"].mean()),
                "rate_s": float(g["s"].mean()),
                "n_s": statline.height,
                "E_minus_y|s": float((statline["E"] - statline["y"]).mean()) if statline.height else float("nan"),
            }
        )
    return pl.DataFrame(out).sort(by)


def q_deciles(rows: pl.DataFrame) -> pl.DataFrame:
    return (
        rows.with_columns(pl.col("q").qcut(10, labels=[f"d{i}" for i in range(1, 11)], allow_duplicates=True).alias("q_decile"))
        .group_by("q_decile")
        .agg(pl.len().alias("n"), pl.col("q").mean().alias("mean_q"), pl.col("s").mean().alias("rate_s"))
        .sort("q_decile")
    )


def diagnose(d: dict[str, pl.DataFrame], q: pl.DataFrame) -> dict[str, pl.DataFrame]:
    out = {}
    for league in d["leagues"].iter_rows(named=True):
        lid, name = league["league_id"], league["name"].split()[0]
        rows = clean_rows(lid, d, q)
        out[lid] = rows
        print(f"\n######## {name}: {rows.height} played snapshot games, weeks {FIRST_CLEAN_WEEK}-{LAST_FINAL_WEEK}"
              f" ({int((~rows['has_row']).sum())} snap-only with no points row)")
        print(f"q_live missing: {rows['q_live'].null_count()}, q_wf missing: {rows['q_wf'].null_count()}")
        for label, subset in (("points rows (live check's set)", rows.filter(pl.col("has_row"))), ("all played", rows)):
            for qcol in ("q_live", "q_wf"):
                split = with_split(subset.drop_nulls(qcol), qcol)
                print(f"\n--- {label}, q = {qcol}")
                print(split_table(split.with_columns(pl.lit("ALL").alias("all")), "all"))
                print(split_table(split, "tier"))
                print("healthy only:")
                print(split_table(split.filter(pl.col("status") == "none"), "tier"))
                if label == "all played":
                    print("q calibration by q decile:")
                    print(q_deciles(split))
        print(f"\n--- context: walk-forward proj_learned rows on every played game, {name}")
        for seasons in ([2024, 2025], [SEASON]):
            wf = with_split(walk_forward_rows(lid, d, seasons), "q_wf")
            if seasons == [SEASON]:
                wf = wf.filter(pl.col("week").is_between(FIRST_CLEAN_WEEK, LAST_FINAL_WEEK))
            wf = wf.with_columns((pl.col("season") * 100 + pl.col("week")).alias("sw"))
            print(f"seasons {seasons}{' weeks 8-13' if seasons == [SEASON] else ''}:")
            print(split_table(wf.with_columns(pl.lit("ALL").alias("all")), "all", "sw"))
            print(split_table(wf, "tier", "sw"))
            print(q_deciles(wf))
    return out


# ---------- step 2: the pre-registered test ----------

FIRST_SCORED_WEEK = 9
T_CRITICAL = -2.776  # two-sided 5%, df 4 (weeks 9 to 13)


def tiered(rows: pl.DataFrame) -> pl.DataFrame:
    return rows.with_columns(pl.col("proj").cut(TIERS, labels=TIER_LABELS, left_closed=False).cast(pl.String).alias("tier"))


def shifted(rows: pl.DataFrame) -> pl.DataFrame:
    """rows (week, proj, y) with `cand`: each week from FIRST_SCORED_WEEK shifted by its tier's
    mean(y - proj) over every earlier week from FIRST_CLEAN_WEEK, floored at 0."""
    rows = tiered(rows)
    parts = []
    for week in range(FIRST_SCORED_WEEK, LAST_FINAL_WEEK + 1):
        train = rows.filter(pl.col("week").is_between(FIRST_CLEAN_WEEK, week - 1))
        shift = train.group_by("tier").agg((pl.col("y") - pl.col("proj")).mean().alias("d"))
        parts.append(
            rows.filter(pl.col("week") == week)
            .join(shift, on="tier", how="left")
            .with_columns((pl.col("proj") + pl.col("d").fill_null(0.0)).clip(lower_bound=0.0).alias("cand"))
        )
    return pl.concat(parts)


def score(held: pl.DataFrame) -> dict[str, float | int | str]:
    by_week = held.group_by("week").agg(
        ((pl.col("cand") - pl.col("y")) ** 2 - (pl.col("proj") - pl.col("y")) ** 2).mean().alias("x")
    )
    x = by_week["x"].to_numpy()
    t = float(x.mean() / (x.std(ddof=1) / np.sqrt(len(x)))) if len(x) > 1 and x.std(ddof=1) > 0 else float("nan")
    rmse_cur = float(((held["proj"] - held["y"]) ** 2).mean() ** 0.5)
    rmse_cand = float(((held["cand"] - held["y"]) ** 2).mean() ** 0.5)
    return {
        "n": held.height,
        "weeks": len(x),
        "rmse_current": round(rmse_cur, 4),
        "rmse_shifted": round(rmse_cand, 4),
        "change_pct": round(100 * (rmse_cand - rmse_cur) / rmse_cur, 2),
        "t": round(t, 2),
        "weeks_better": f"{int((x < 0).sum())}/{len(x)}",
        "bias_current": round(float((held["proj"] - held["y"]).mean()), 3),
        "bias_shifted": round(float((held["cand"] - held["y"]).mean()), 3),
        "passes": bool(rmse_cand < rmse_cur and t <= T_CRITICAL),
    }


def test(rows_by_league: dict[str, pl.DataFrame], names: dict[str, str]) -> None:
    print("\n======== step 2: per-tier shift on the final projection, walk-forward weeks 9-13")
    verdicts = []
    for lid, rows in rows_by_league.items():
        held = shifted(rows.select("week", "proj", "y", "s", "status", "has_row"))
        main_row = {"league": names[lid], "rows": "all played (decisive)", **score(held)}
        verdicts.append(main_row["passes"])
        out = [
            main_row,
            {"league": names[lid], "rows": "healthy", **score(held.filter(pl.col("status") == "none"))},
            {"league": names[lid], "rows": "stat-line only (live check)", **score(held.filter(pl.col("s") == 1.0))},
        ]
        print(pl.DataFrame(out))
        print("shift by tier and week (fit on earlier weeks):")
        print(held.group_by("week", "tier").agg(pl.col("d").first(), pl.len()).sort("week", "tier")
              .pivot(on="tier", index="week", values="d"))
        print("by tier, all played:")
        print(pl.DataFrame([{"tier": t, **score(g)} for (t,), g in held.group_by("tier")]).sort("tier"))
    print(f"\nVERDICT: {'SHIP' if all(verdicts) else 'REJECT'} (needs RMSE better and t <= {T_CRITICAL} in both leagues)")


def self_check() -> None:
    """The split adds up to the bias exactly; the shift recovers a known per-tier offset and
    uses only earlier weeks."""
    rng = np.random.default_rng(0)
    weeks = np.repeat(np.arange(FIRST_CLEAN_WEEK, LAST_FINAL_WEEK + 1), 400)
    proj = rng.uniform(0.0, 20.0, weeks.size)
    y = proj + np.where(proj <= 3.0, 1.0, 0.0) + rng.normal(0, 0.5, weeks.size)
    held = shifted(pl.DataFrame({"week": weeks, "proj": proj, "y": y}))
    low = held.filter(pl.col("tier") == "<=3")
    assert abs(float(low["d"].mean()) - 1.0) < 0.1, low["d"].mean()
    assert score(held)["passes"], score(held)
    leak = pl.DataFrame({"week": weeks, "proj": proj, "y": proj + np.where(weeks == LAST_FINAL_WEEK, 5.0, 0.0)})
    assert float(shifted(leak)["d"].abs().max()) < 1e-9  # the last week's offset is never seen
    rows = pl.DataFrame(
        {"proj": [2.0, 5.0, 0.5, 12.0], "q": [0.5, 0.9, 0.2, 1.0], "s": [1.0, 1.0, 0.0, 1.0],
         "y": [6.0, 3.0, 0.0, 10.0], "week": [1, 1, 2, 2]}  # fmt: skip
    )
    split = with_split(rows, "q")
    assert np.allclose(split["err"], split["q_part"] + split["e_part"])
    print("self-check passed: q part + E part = bias; a known +1 low-tier offset is recovered and passes; no week sees its own offset")


def main() -> None:
    self_check()
    d = load()
    q = live_q(d)
    rows = diagnose(d, q)
    names = {r["league_id"]: r["name"].split()[0] for r in d["leagues"].iter_rows(named=True)}
    test(rows, names)
    print("\nThe two leagues score the same games: read them as one test.")


if __name__ == "__main__":
    main()
