import type { ActionRow } from "@/lib/digestTypes";
import { confidenceFromShare } from "@/viz";
import { type WinProbability, WIN_PROB_OPTION, optionFor } from "./logic";

// The recommended actions (lineup, waiver, injury) as My team's "Do this now", Home's to-dos and the digest show them.

const POINTS_IN_TEXT = /([+-]\d+(?:\.\d+)?) points/;

/** The action text carries its gain ("+4.1 points"); there is no separate field yet. */
export function actionPoints(text: string): number | null {
  const m = POINTS_IN_TEXT.exec(text);
  return m ? Number(m[1]) : null;
}

/** Only the win-probability action has a measured share of simulations that favour it. */
export function actionShare(action: ActionRow, data: WinProbability | null): number | null {
  if (action.kind !== "Win probability" || data === null) return null;
  return optionFor(data, WIN_PROB_OPTION)?.share_better ?? null;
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
