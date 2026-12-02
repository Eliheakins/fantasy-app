import type { components } from "@/api/schema";
import type { League } from "@/api/types";
import { type ScoreboardRow, isMine, orderedSides } from "@/lib/scoreboard";
import { confidenceFromShare, formatNumber, formatPercent } from "@/viz";
import { type Outcome, finalOutcome, shownPoints } from "../scoreRules";

type Schemas = components["schemas"];
export type SeasonOdds = Schemas["SeasonOddsRow"];
export type ActionRow = Schemas["ActionRow"];
export type WinProbability = Schemas["WinProbabilityData"];

/** "Lisan · 4-5 · 1272.9 points for": the team, its record and points for, with fallbacks for missing fields. */
export function teamLine(l: League): string {
  const record = l.wins == null || l.losses == null ? "no record yet" : l.record;
  const pf = l.points_for == null ? "no points yet" : `${l.points_for.toFixed(1)} points for`;
  return [l.team_name, record, pf].filter(Boolean).join(" · ");
}

const DECIMAL_BELOW = 0.1;

/** One rule for every season odd: whole percents, one decimal under 10% so small odds do not read as 0. */
export function oddsPercent(fraction: number | null | undefined): string {
  if (fraction == null) return "–";
  return fraction < DECIMAL_BELOW ? `${(fraction * 100).toFixed(1)}%` : formatPercent(fraction);
}

export function myOdds(rows: readonly SeasonOdds[]): SeasonOdds | null {
  return rows.find((r) => r.is_me) ?? null;
}

export type OddsKey = "playoffs" | "bye" | "title" | "wins";

/** The four season odds every summary shows, in order; dashes when my row is missing. */
export function oddsStats(mine: SeasonOdds | null): { key: OddsKey; label: string; value: string }[] {
  return [
    { key: "playoffs", label: "Make playoffs", value: oddsPercent(mine?.p_playoffs) },
    { key: "bye", label: "First-round bye", value: oddsPercent(mine?.p_bye) },
    { key: "title", label: "Win the title", value: oddsPercent(mine?.p_title) },
    { key: "wins", label: "Expected wins", value: mine?.exp_wins == null ? "–" : formatNumber(mine.exp_wins) },
  ];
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
  const row = rows.find(isMine);
  if (!row) return null;
  const [me, them] = orderedSides(row);
  const outcome = finalOutcome(row.status, me, them);
  return {
    status: row.status,
    me: shownPoints(me, row.status),
    them: shownPoints(them, row.status),
    opponent: them.team_name,
    outcome: outcome && OUTCOME_LABEL[outcome],
  };
}

const POINTS_IN_TEXT = /([+-]\d+(?:\.\d+)?) points/;

/** The action text carries its gain ("+4.1 points"); there is no separate field yet. */
export function actionPoints(text: string): number | null {
  const m = POINTS_IN_TEXT.exec(text);
  return m ? Number(m[1]) : null;
}

/** Only the win-probability action has a measured share of simulations that favour it. */
export function actionShare(action: ActionRow, data: WinProbability | null): number | null {
  if (action.kind !== "Win probability" || data === null) return null;
  return data.options.find((o) => o.option === "win_prob")?.share_better ?? null;
}

/** Below these an action is inside the noise: it is not worth a move. */
const MIN_WIN_EDGE_POINTS = 0.5;
const MIN_ACTION_POINTS = 0.5;

const CONFIDENCE_PREFIX = /^(clear|lean|toss-up):\s*/i;
const POINTS_SUFFIX = /,?\s*\(?[+-]\d+(?:\.\d+)?\s*points\)?/;
const WIN_PAIR = /\((\d+(?:\.\d+)?)% vs (\d+(?:\.\d+)?)% to win\)/;

/** The action sentence without the confidence word and the point gain, which are shown beside it. */
export function actionSentence(text: string): string {
  return text.replace(CONFIDENCE_PREFIX, "").replace(POINTS_SUFFIX, "").trim();
}

/** Gain in points: the structured field, else read out of the text. */
export function actionGain(a: ActionRow): number | null {
  return a.delta_points ?? actionPoints(a.text);
}

/** Percentage-point edge in "(98.6% vs 98.3% to win)", or null when the text has none. */
function winEdge(text: string): number | null {
  const m = WIN_PAIR.exec(text);
  return m ? Number(m[1]) - Number(m[2]) : null;
}

/** Drops actions whose edge is inside the noise band or whose confidence is a toss-up. */
export function worthActing(a: ActionRow, share: number | null): boolean {
  if (share !== null && confidenceFromShare(share) === "toss-up") return false;
  const edge = winEdge(a.text);
  if (edge !== null && Math.abs(edge) < MIN_WIN_EDGE_POINTS) return false;
  const gain = actionGain(a);
  return gain === null || edge !== null || Math.abs(gain) >= MIN_ACTION_POINTS;
}

/** The first action worth making (the API orders them), or null when nothing clears the noise. */
export function topAction(actions: readonly ActionRow[], odds: WinProbability | null): ActionRow | null {
  return actions.find((a) => worthActing(a, actionShare(a, odds))) ?? null;
}
