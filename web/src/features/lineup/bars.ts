import { type ScoreboardRow, isMine, orderedSides } from "@/lib/scoreboard";

export type MatchupBar = {
  name: string;
  mine: boolean;
  /** Points scored: the whole bar once final, the solid part while live, nothing before kickoff. */
  scored: number;
  /** Projected points still to come, drawn lighter: the rest of the projection while live, all of it before kickoff. */
  rest: number;
  /** The number beside the bar: final points, points so far, or the projection. */
  value: number;
  scoredFraction: number;
  restFraction: number;
};

export type MatchupBars = { status: ScoreboardRow["status"]; bars: MatchupBar[] };

/** My matchup as one horizontal bar per team on one scale (the larger team total fills the track); null without a matchup. */
export function matchupBars(rows: readonly ScoreboardRow[]): MatchupBars | null {
  const row = rows.find(isMine);
  if (!row) return null;
  const parts = orderedSides(row).map((s) => {
    const scored = row.status === "Not started" ? 0 : s.points;
    const rest = row.status === "Final" ? 0 : Math.max(s.projected - scored, 0);
    return { name: s.team_name, mine: s.is_me, scored, rest, value: row.status === "Not started" ? s.projected : s.points };
  });
  const max = Math.max(...parts.map((p) => p.scored + p.rest));
  const share = (n: number): number => (max > 0 ? n / max : 0);
  return { status: row.status, bars: parts.map((p) => ({ ...p, scoredFraction: share(p.scored), restFraction: share(p.rest) })) };
}
