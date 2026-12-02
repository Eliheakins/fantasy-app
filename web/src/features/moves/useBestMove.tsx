import type { ReactNode } from "react";
import { EffectText } from "@/features/effects/EffectText";
import { OUT_MESSAGE, SEASON_OVER, isDone } from "@/features/effects/phase";
import { deadlineWeekState } from "@/lib/deadline";
import { useLeague, useLeagueRow } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";
import { useHeld } from "@/lib/useHeld";
import { MOVE_NOISE_PERCENT, moveHeadline, worthMove } from "./moves";
import { type MovesState, useMoves } from "./useMoves";

const LOOKING = "Looking for your best move…";

export type BestMove = MovesState & {
  /** The page's answer: the best move, or why there is none. */
  title: string;
  /** The best move's effect, when it is worth making. */
  answer: ReactNode;
  /** The trade deadline week while it is this week; null otherwise. */
  closingWeek: number | null;
};

/** The moves and the headline that answers the Adds & trades overview, held through a background refetch. */
export function useBestMove(): BestMove {
  const state = useMoves();
  const { addsPending, tradesPending, moves, addsError, tradesFailed, phase } = state;
  const { league } = useLeague();
  const { team } = useTeam();
  const row = useLeagueRow();
  const done = isDone(phase);
  const top = moves[0];
  const pending = addsPending || tradesPending;
  const failures = [addsError !== null, tradesFailed].filter(Boolean).length;
  const title = done
    ? phase === "out"
      ? OUT_MESSAGE
      : (row?.playoff_label ?? SEASON_OVER)
    : pending && !top
      ? LOOKING
      : failures === 2
        ? "Moves did not load"
        : moveHeadline(top, failures > 0 || pending);
  const answer = !done && top && worthMove(top) ? <EffectText todo={top} playoffNoise={MOVE_NOISE_PERCENT} inline /> : undefined;
  // a background refetch must not unmount the number the reader has open
  const held = useHeld({ title, answer }, pending, `${league}|${team}`);
  // on first load the list fills in halves: name the best move so far rather than hold the loading title
  const header = held.title === LOOKING ? { title, answer } : held;
  const lastRegular = row?.playoff_week_start == null ? null : row.playoff_week_start - 1;
  const closing = deadlineWeekState(row?.current_week, row?.trade_deadline, lastRegular) === "closing";
  return { ...state, ...header, closingWeek: closing ? (row?.trade_deadline ?? null) : null };
}
