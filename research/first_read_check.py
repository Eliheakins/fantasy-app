"""Does first-read target share (FTN charting `read_thrown`) add held-out accuracy to the learned model?

Pre-registered 2026-12-10, written before any run of this script; not changed after.

Not tested before: `pbp_features_check.py` (rejected 10-25) used FTN's catchable, contested and
drop shares and team play-action, motion, screen and no-huddle rates, never `read_thrown`.

Data: FTN charting via nflverse (`load_ftn_charting`, "FTN Data via nflverse", CC BY-SA 4.0),
2022 to 2026 week 13, cached in research/scratch/first_read/ (gitignored, never committed).
`read_thrown` codes: 1 first read, 2 second, CHK checkdown, DES designed throw, SD scramble drill,
0 (2023 on) or null (2022) no throw. Code 1 is present in 2022 at the same rate as later seasons
(10,274 of about 19,500 charted throws), so 2022 counts; seasons before 2022 have no chart and the
features are null there (the GBM takes NaN; nothing is imputed). Play-by-play comes from the shared
cache data/raw/pbp, joined on nflverse game_id and play_id.

Feature, per player-game (regular season, two-point tries excluded, a target is a pass attempt
with a receiver):
  fr_share  his first-read targets / his team's first-read targets in that game. Every player
            with an offensive snap (nfl_snaps) or a target in a charted team-game has a row, 0
            when none of the first reads went to him.
  fr_rate   his first-read targets / his charted targets (null with no target; carried forward).
Lagged as the model's usage features are (`learn.state_frame`): exponentially weighted means at
half-lives 2, 4 and 8 games over the player's earlier charted games (a missing value carries the
earlier one forward) and the last value, joined strictly before the target game (as
`lags.lag_asof`, shift 0 = one game ahead). 8 columns appended to the production design matrix.

Test: the production model exactly (`role_features_check.panels` and `walk`: `learn.build_features`,
`learn.design`, `learn.fit_predict` with fixed 160 iterations and random_state 0, walk-forward by
season with `learn.train_seasons`, stat-less played games projected but never trained on), with
and without the 8 columns. q (stored `stat_line` table) is held fixed, so only E changes. Scored on
2024, 2025 and 2026 weeks 1 to 13, on every played game (no stat line scores 0), q * E, per league.
Paired per-week t on the squared error, base minus new (positive = new better; this is the brief's
t <= -2 on new minus base). Placebo: the 8 columns shuffled together within season, week and
position, seeds 7, 8 and 9. Also reported, not part of the rule: by season, by position, protocol
rows (E on `compare_to_baseline` rows) and the rows with the feature non-null.

Ship rule, every part in BOTH leagues:
  1. played RMSE lower with the feature;
  2. paired per-week t >= 2 (base minus new);
  3. gain above the 0.1% refit-noise band (research/CLAUDE.md);
  4. gain minus the largest of the three placebo gains >= 0.1 percentage points (no comparable
     placebo gain).

Run from the repo root after `learn` with stat_line_model on (data/ must hold the tables):
    OMP_NUM_THREADS=3 uv run python research/first_read_check.py
"""

import sys
from pathlib import Path

import nflreadpy as nfl
import numpy as np
import polars as pl

sys.path.insert(0, str(Path(__file__).parent))
import role_features_check as rfc  # noqa: E402

from fantasy import store  # noqa: E402
from fantasy.store import week_index  # noqa: E402
from nfl_stat.pipeline.pbp_source import read_pbp  # noqa: E402

SCRATCH = Path(__file__).resolve().parent / "scratch" / "first_read"
rfc.SCRATCH = SCRATCH  # its panels and caches go to this script's folder
rfc.LAST_2026_WEEK = 13
FTN_SEASONS = list(range(2022, 2027))
HALF_LIVES = (2, 4, 8)
BASE_COLS = ["fr_share", "fr_rate"]
COLS = [f"fr_{c}_{s}" for c in BASE_COLS for s in (*[f"hl{h}" for h in HALF_LIVES], "last")]
PLACEBO_SEEDS = (7, 8, 9)
NOISE_PCT = 0.1
MIN_T = 2.0
KEYS = rfc.KEYS
POSITIONS = ("QB", "RB", "WR", "TE")


def ftn() -> pl.DataFrame:
    def build() -> pl.DataFrame:
        parts = []
        for s in FTN_SEASONS:
            d = nfl.load_ftn_charting([s])
            parts.append(d.drop([c for c, t in d.schema.items() if isinstance(t, pl.Datetime)]))
        return pl.concat(parts, how="diagonal_relaxed")

    return rfc.cached("ftn", build)


def first_read_table() -> pl.DataFrame:
    """gsis_id, season, week, fr_share, fr_rate per player-game in charted team-games."""
    cols = ["game_id", "play_id", "season", "week", "season_type", "posteam", "pass_attempt",
            "receiver_player_id", "two_point_attempt"]  # fmt: skip
    plays = pl.concat([read_pbp(s, cols) for s in FTN_SEASONS], how="diagonal_relaxed").filter(
        (pl.col("season_type") == "REG")
        & (pl.col("pass_attempt") == 1)
        & pl.col("receiver_player_id").is_not_null()
        & (pl.col("two_point_attempt").fill_null(0) == 0)
    )
    chart = ftn().select(
        pl.col("nflverse_game_id").alias("game_id"),
        pl.col("nflverse_play_id").cast(pl.Float64).alias("play_id"),
        pl.col("read_thrown").str.strip_chars().alias("read"),
    ).unique(["game_id", "play_id"])
    tgt = plays.with_columns(pl.col("play_id").cast(pl.Float64)).join(
        chart, on=["game_id", "play_id"], how="inner"
    )
    print(f"targets {plays.height}, charted {tgt.height}, read null {tgt['read'].null_count()}")
    tgt = tgt.filter(pl.col("read").is_not_null()).with_columns(
        (pl.col("read") == "1").cast(pl.Float64).alias("first")
    )
    game = ["game_id", pl.col("posteam").alias("team")]
    player = tgt.group_by(*game, pl.col("receiver_player_id").alias("gsis_id")).agg(
        pl.len().cast(pl.Float64).alias("tgt"), pl.col("first").sum().alias("fr")
    )
    team = tgt.group_by(*game, "season", "week").agg(pl.col("first").sum().alias("fr_team"))
    snaps = store.read_table("nfl_snaps", "raw").filter(
        (pl.col("offense_snaps") > 0) & pl.col("gsis_id").is_not_null()
    )
    who = pl.concat(
        [snaps.select("game_id", "team", "gsis_id"), player.select("game_id", "team", "gsis_id")]
    ).unique()
    rows = (
        team.join(who, on=["game_id", "team"], how="inner")
        .join(player, on=["game_id", "team", "gsis_id"], how="left")
        .with_columns(pl.col("tgt", "fr").fill_null(0.0))
    )
    charted_snaps = snaps.filter(pl.col("season").is_in(FTN_SEASONS) & (pl.col("game_id").is_in(team["game_id"].implode())))
    unmatched = charted_snaps.join(team, on=["game_id", "team"], how="anti").height
    print(f"player-games {rows.height}; snap rows in charted games with no team match {unmatched}")
    return rows.select(
        "gsis_id",
        pl.col("season").cast(pl.Int64),
        pl.col("week").cast(pl.Int64),
        (pl.col("fr") / pl.col("fr_team").replace(0.0, None)).alias("fr_share"),
        (pl.col("fr") / pl.col("tgt").replace(0.0, None)).alias("fr_rate"),
    ).unique(["gsis_id", "season", "week"])


def lagged(target: pl.DataFrame, table: pl.DataFrame) -> pl.DataFrame:
    """The fr columns' weighted means at each half-life and last value, from games strictly
    before the target (as lags.lag_asof with shift 0)."""
    exprs = []
    for c in BASE_COLS:
        exprs += [
            pl.col(c).forward_fill().ewm_mean(half_life=h).over("gsis_id").alias(f"fr_{c}_hl{h}")
            for h in HALF_LIVES
        ]
        exprs.append(pl.col(c).alias(f"fr_{c}_last"))
    state = (
        table.sort("gsis_id", "season", "week")
        .with_columns(*exprs, week_index().alias("t"))
        .select("gsis_id", "t", *COLS)
        .sort("t")
    )
    left = target.with_columns(week_index().alias("t")).sort("t")
    return left.join_asof(
        state,
        on="t",
        by="gsis_id",
        strategy="backward",
        allow_exact_matches=False,
        check_sortedness=False,
    ).drop("t")


def no_lookahead(table: pl.DataFrame) -> None:
    """Self-check: a target's lag never changes when that game's own value changes."""
    probe = (
        table.filter(pl.col("season") == 2024)
        .unique("gsis_id", keep="last", maintain_order=True)
        .head(200)
        .select("gsis_id", "season", "week")
    )
    a = lagged(probe, table).sort("gsis_id", "season", "week")
    b = lagged(probe, table.with_columns(pl.col(BASE_COLS) * 0 + 9.0)).sort(
        "gsis_id", "season", "week"
    )
    same = probe.join(table, on=["gsis_id", "season", "week"])  # rows whose own game is in table
    assert same.height > 0
    # change only the target games' own values: the lag must not move
    bumped = table.join(
        probe.with_columns(pl.lit(True).alias("_p")), on=["gsis_id", "season", "week"], how="left"
    ).with_columns(
        *[pl.when(pl.col("_p")).then(9.0).otherwise(pl.col(c)).alias(c) for c in BASE_COLS]
    ).drop("_p")
    c = lagged(probe, bumped).sort("gsis_id", "season", "week")
    assert a.select(COLS).equals(c.select(COLS)), "lag reads the target game"
    assert not a.select(COLS).equals(b.select(COLS))  # sanity: earlier games do move it
    print("no-lookahead self-check passed")


def main() -> None:
    table = first_read_table()
    no_lookahead(table)
    panels, _ = rfc.panels()
    names = {
        r["league_id"]: r["name"].split()[0]
        for r in store.read_table("leagues", "raw").iter_rows(named=True)
    }
    scored = rfc.scored_frame().with_columns(
        pl.col("league_id").replace_strict(names).alias("league")
    )
    report, verdicts = [], {}
    for lid, panel in panels.items():
        frame = lagged(panel, table)
        assert frame.height == panel.height
        cover = (
            frame.filter(pl.col("season").is_in(rfc.SCORED))
            .select(pl.any_horizontal(pl.col(COLS).is_not_null()).mean())
            .item()
        )
        print(f"{names[lid]}: non-null coverage on scored seasons {cover:.3f}")
        base = rfc.walk(panel, []).rename({"e": "base"})
        cand = rfc.walk(frame, COLS).rename({"e": "cand"})
        rows = (
            scored.filter(pl.col("league_id") == lid)
            .join(base, on=KEYS)
            .join(cand, on=KEYS)
            .join(frame.select(*KEYS, pl.col("fr_fr_share_hl4").is_not_null().alias("cov")), on=KEYS)
        )
        diff = rows.select((pl.col("base") - pl.col("stored_e")).abs().max()).item()
        print(f"reproduce {names[lid]}: {rows.height} rows, max |E - stored E| {diff:.2e}")
        for i, seed in enumerate(PLACEBO_SEEDS):
            plac = rfc.walk(rfc.permuted(frame, COLS, seed), COLS).rename({"e": f"plac{i}"})
            rows = rows.join(plac, on=KEYS)
        q = [(pl.col("q") * pl.col(c)).alias(f"q{c}") for c in
             ["base", "cand", *[f"plac{i}" for i in range(len(PLACEBO_SEEDS))]]]  # fmt: skip
        rows = rows.with_columns(*q)
        rows.write_parquet(SCRATCH / f"rows_{names[lid]}.parquet")
        played = rfc.score(rows, "qbase", "qcand")
        placs = [rfc.score(rows, "qbase", f"qplac{i}") for i in range(len(PLACEBO_SEEDS))]
        cuts = [("played", "all", played)]
        cuts += [(f"placebo{s}", "all", p) for s, p in zip(PLACEBO_SEEDS, placs, strict=True)]
        cuts += [("protocol", "all", rfc.score(rows.filter(pl.col("protocol")), "base", "cand"))]
        cuts += [("played", "covered", rfc.score(rows.filter(pl.col("cov")), "qbase", "qcand"))]
        cuts += [
            ("played", str(s), rfc.score(rows.filter(pl.col("season") == s), "qbase", "qcand"))
            for s in rfc.SCORED
        ]
        for p in POSITIONS:
            pos = rows.filter(pl.col("position") == p)
            cuts += [("played", p, rfc.score(pos, "qbase", "qcand"))]
            cuts += [(f"placebo{PLACEBO_SEEDS[0]}", p, rfc.score(pos, "qbase", "qplac0"))]
        report += [{"league": names[lid], "rows": r, "cut": c, **s} for r, c, s in cuts]
        max_plac = max(float(p["gain_pct"]) for p in placs)  # type: ignore[arg-type]
        gain, t = float(played["gain_pct"]), float(played["t"])  # type: ignore[arg-type]
        verdicts[names[lid]] = {
            "lower": gain > 0,
            "t>=2": t >= MIN_T,
            "above_noise": gain > NOISE_PCT,
            "beats_placebo": gain - max_plac >= NOISE_PCT,
        }
    out = pl.DataFrame(report)
    out.write_csv(SCRATCH / "results.csv")
    print(out)
    ships = all(all(v.values()) for v in verdicts.values())
    print(f"verdict: {'SHIPS' if ships else 'does not ship'} {verdicts}")


if __name__ == "__main__":
    main()
