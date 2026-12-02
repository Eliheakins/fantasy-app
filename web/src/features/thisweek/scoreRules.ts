import type { ScoreboardRow, ScoreboardSide } from "@/lib/scoreboard";

// The score rules every board and summary shares. They sit here because features may not edit lib/; they could move to
// lib/scoreboard.ts beside sideScore, which applies the same projected-before-kickoff rule as formatted text.

export type Outcome = "won" | "lost" | "tied";
type Status = ScoreboardRow["status"];
type Points = Pick<ScoreboardSide, "points">;

/** How `me` did against `them` once the matchup is final; null while it is open. */
export function finalOutcome(status: Status, me: Points, them: Points): Outcome | null {
  if (status !== "Final") return null;
  return me.points > them.points ? "won" : me.points < them.points ? "lost" : "tied";
}

/** The roster id that won a final, or null while the matchup is open or when it was tied. */
export function winnerId(row: ScoreboardRow): number | null {
  const outcome = finalOutcome(row.status, row.a, row.b);
  return outcome === "won" ? row.a.roster_id : outcome === "lost" ? row.b.roster_id : null;
}

/** The number a side shows: its projection before kickoff, its points once the game is on or over. */
export const shownPoints = (side: Pick<ScoreboardSide, "points" | "projected">, status: Status): number =>
  status === "Not started" ? side.projected : side.points;
