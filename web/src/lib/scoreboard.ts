import type { components } from "@/api/schema";
import { formatNumber, formatPercent } from "@/viz";

type Schemas = components["schemas"];
export type ScoreboardRow = Schemas["ScoreboardRow"];
export type ScoreboardSide = Schemas["ScoreboardSide"];
type Status = ScoreboardRow["status"];
type Points = Pick<ScoreboardSide, "points">;

// The score rules every board and summary shares.

export type Outcome = "won" | "lost" | "tied";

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

/** The viewed team's side first, so the card reads "you, then them". */
export function orderedSides(row: ScoreboardRow): [ScoreboardSide, ScoreboardSide] {
  return row.b.is_me && !row.a.is_me ? [row.b, row.a] : [row.a, row.b];
}

export const isMine = (row: ScoreboardRow): boolean => row.a.is_me || row.b.is_me;

/** A team's name, marked "(you)" for the viewed team. */
export function sideName(side: { team_name: string; is_me: boolean }): string {
  return side.is_me ? `${side.team_name} (you)` : side.team_name;
}

/** My matchup first, the rest in the order Sleeper gives them; returns a new array. */
export const sortMineFirst = (rows: readonly ScoreboardRow[]): ScoreboardRow[] => [
  ...rows.filter(isMine),
  ...rows.filter((r) => !isMine(r)),
];

export type SideScore = { value: string; unit: "final" | "so far" | "proj"; win: string | null; projected?: string };

/** The number a side shows: final points, points so far plus the projected final, or the projection before kickoff. */
export function sideScore(side: ScoreboardSide, status: Status): SideScore {
  const value = formatNumber(shownPoints(side, status));
  if (status === "Final") return { value, unit: "final", win: null };
  const win = side.win_prob === null ? null : formatPercent(side.win_prob);
  if (status === "Live") return { value, unit: "so far", win, projected: formatNumber(side.projected) };
  return { value, unit: "proj", win };
}

/** Earliest timed kickoff of the week, or null. */
export function firstKickoff(kickoffs: readonly { kickoff: string | null }[]): Date | null {
  const times = kickoffs.flatMap((k) => (k.kickoff === null ? [] : [Date.parse(k.kickoff)])).filter(Number.isFinite);
  return times.length ? new Date(Math.min(...times)) : null;
}

/** "Final", "Live", or the week's first kickoff (New York time) for a matchup still to start. */
export function matchupStatus(status: Status, kickoff: Date | null): string {
  if (status !== "Not started" || kickoff === null) return status;
  return kickoff
    .toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" })
    .replace(",", "");
}

export const LIVE_NOTE = "Live points are only as fresh as the last refresh; win chances count the points already scored.";
