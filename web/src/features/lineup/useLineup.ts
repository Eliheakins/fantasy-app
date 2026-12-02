import type { ApiState } from "@/api/envelope";
import { useLeagueApi } from "@/lib/league";
import type { ScoreboardRow } from "@/lib/scoreboard";
import type { LineupRow, WinProbability } from "./logic";

export type LineupData = {
  lineup: ApiState<LineupRow[]>;
  odds: ApiState<WinProbability>;
  board: ApiState<ScoreboardRow[]>;
};

/** The selected league's lineup, its win-probability simulation and the scoreboard for `week` (the page's ?week=). */
export function useLineup(week: number): LineupData {
  return {
    lineup: useLeagueApi("/api/leagues/{league}/lineup", { week }),
    odds: useLeagueApi("/api/leagues/{league}/win-probability", { week }),
    board: useLeagueApi("/api/leagues/{league}/scoreboard", { week }),
  };
}

/** The ready value of a state, else null. */
export const readyOr = <T>(state: ApiState<T>): T | null => (state.kind === "ready" ? state.data : null);
