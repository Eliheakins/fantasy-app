import type { League } from "@/api/types";
import { type Outcome, type ScoreboardRow, finalOutcome, myMatchup, shownPoints } from "@/lib/scoreboard";

/** "Lisan · 4-5 · 1272.9 points for": the team, its record and points for, with fallbacks for missing fields. */
export function teamLine(l: League): string {
  const record = l.wins == null || l.losses == null ? "no record yet" : l.record;
  const pf = l.points_for == null ? "no points yet" : `${l.points_for.toFixed(1)} points for`;
  return [l.team_name, record, pf].filter(Boolean).join(" · ");
}

export type MatchupScore = {
  status: ScoreboardRow["status"];
  me: number;
  them: number;
  opponent: string;
  /** Set once the matchup is final. */
  outcome: "Won" | "Lost" | "Tied" | null;
};

const OUTCOME_LABEL: Record<Outcome, NonNullable<MatchupScore["outcome"]>> = { won: "Won", lost: "Lost", tied: "Tied" };

/** My matchup's score: final or live points, the projections before kickoff; null when I have no matchup this week. */
export function myMatchupScore(rows: readonly ScoreboardRow[]): MatchupScore | null {
  const matchup = myMatchup(rows);
  if (!matchup) return null;
  const { row, me, them } = matchup;
  const outcome = finalOutcome(row.status, me, them);
  return {
    status: row.status,
    me: shownPoints(me, row.status),
    them: shownPoints(them, row.status),
    opponent: them.team_name,
    outcome: outcome && OUTCOME_LABEL[outcome],
  };
}
