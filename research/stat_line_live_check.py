"""Is the live projection calibrated now that it carries q = P(stat line | played)?

The stat-line model was switched on 2026-10-26 (docs/decisions.md), so clean snapshots from
week 8 store q times the projection; week 7's were saved before the switch. On the scored rows of
`blend_weight.league_rows` (our calibrated projection, latest snapshot before kickoff), report
bias (projection minus actual) and RMSE by week and by projection tier.

Rule (report only, set before the run): flag a tier whose bias exceeds 1 point with |t| >= 2
(t clustered by week) in both leagues as a candidate for a recalibration test.
"""

import numpy as np
import polars as pl

from blend_weight import league_rows
from fantasy import store

TIERS = [3.0, 6.0, 10.0, 15.0]
LAST_FINAL_WEEK = 13


def week_t(frame: pl.DataFrame) -> float:
    """t of the mean bias with each week as one observation."""
    per_week = frame.group_by("week").agg(pl.col("err").mean())["err"].to_numpy()
    if len(per_week) < 2 or per_week.std(ddof=1) == 0:
        return float("nan")
    return float(per_week.mean() / (per_week.std(ddof=1) / np.sqrt(len(per_week))))


def summary(rows: pl.DataFrame, by: str) -> pl.DataFrame:
    out = []
    for key, part in rows.group_by(by, maintain_order=True):
        out.append(
            {
                by: key[0],
                "n": part.height,
                "bias": round(float(part["err"].mean()), 3),
                "rmse": round(float(np.sqrt((part["err"] ** 2).mean())), 3),
                "t_week": round(week_t(part), 2),
            }
        )
    return pl.DataFrame(out).sort(by)


def main() -> None:
    for league in store.read_table("leagues", "raw").iter_rows(named=True):
        scored, _, _, _ = league_rows(league)
        rows = scored.filter(pl.col("week") <= LAST_FINAL_WEEK).with_columns(
            (pl.col("ours") - pl.col("actual")).alias("err"),
            pl.col("ours").cut(TIERS).cast(pl.String).alias("tier"),
            pl.col("status").fill_null("none").alias("status"),
            pl.when(pl.col("week") >= 8).then(pl.lit("q on")).otherwise(pl.lit("q off")).alias("switch"),
        )
        print(f"\n=== {league['name']}: {rows.height} player-games, weeks {rows['week'].min()}-{rows['week'].max()}")
        print(summary(rows, "switch"))
        print(summary(rows, "week"))
        on = rows.filter(pl.col("switch") == "q on")
        print(summary(on, "tier"))
        print(summary(on, "status"))
        print(summary(on.filter(pl.col("status") == "none"), "tier"))
    print("\nThe two leagues score the same games: read them as one test.")


if __name__ == "__main__":
    main()
