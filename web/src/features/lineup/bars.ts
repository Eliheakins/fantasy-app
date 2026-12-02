import { type ScoreboardRow, type ScoreboardSide, myMatchup, shownPoints, spokenScore } from "@/lib/scoreboard";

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
  /** The bar in words, for a screen reader: the team's name and its score. */
  spoken: string;
};

/** My bar, then the opponent's. */
export type MatchupBars = { status: ScoreboardRow["status"]; bars: [MatchupBar, MatchupBar] };

/** My matchup as one horizontal bar per team on one scale (the larger team total fills the track); null without a matchup. */
export function matchupBars(rows: readonly ScoreboardRow[]): MatchupBars | null {
  const matchup = myMatchup(rows);
  if (!matchup) return null;
  const { status } = matchup.row;
  const part = (s: ScoreboardSide) => {
    const scored = status === "Not started" ? 0 : s.points;
    const rest = status === "Final" ? 0 : Math.max(s.projected - scored, 0);
    return { name: s.team_name, mine: s.is_me, scored, rest, value: shownPoints(s, status), spoken: spokenScore(s, status, s.team_name) };
  };
  const [me, them] = [part(matchup.me), part(matchup.them)];
  const max = Math.max(me.scored + me.rest, them.scored + them.rest);
  const share = (n: number): number => (max > 0 ? n / max : 0);
  const bar = (p: ReturnType<typeof part>): MatchupBar => ({ ...p, scoredFraction: share(p.scored), restFraction: share(p.rest) });
  return { status, bars: [bar(me), bar(them)] };
}
