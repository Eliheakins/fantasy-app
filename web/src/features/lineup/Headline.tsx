import type { ReactNode } from "react";
import type { ApiState } from "@/api/envelope";
import type { ScoreboardRow } from "@/lib/scoreboard";
import { Explain, ExplainDelta, NOISE_PERCENT, formatNumber, formatPercent } from "@/viz";
import { OPTION_OF, RECOMMENDED_OBJECTIVE, startAnswer, weekOverText } from "./calls";
import { SLEEPER_WIN_WHY, winChanceWhy } from "./explain";
import {
  type LineupRow,
  type Option,
  SLEEPER_NOW_OPTION,
  type WinProbability,
  headline,
  noProjectionsText,
  optionFor,
  rowsFor,
  sleeperKnown,
} from "./logic";

/** `shown` is the team total with K and DEF; without the simulation it is the skill slots only. */
function Answer({
  shown,
  skillOnly,
  win,
  sleeperWin,
  option,
}: {
  shown: number;
  skillOnly: boolean;
  win: number | null;
  sleeperWin: number | null;
  option: Option | undefined;
}) {
  const change = win !== null && sleeperWin !== null ? (win - sleeperWin) * 100 : null;
  return (
    <>
      This lineup projects <strong className="font-semibold">{formatNumber(shown)} points</strong>
      {skillOnly && " from the skill slots"}
      {win !== null && (
        <>
          {" "}
          and has a{" "}
          <Explain why={winChanceWhy(option)}>
            <strong className="font-semibold">{formatPercent(win)}</strong>
          </Explain>{" "}
          chance to win
        </>
      )}
      {change !== null && (
        <>
          {" "}
          (<ExplainDelta points={change} noise={NOISE_PERCENT} why={SLEEPER_WIN_WHY} /> points against what is set in Sleeper now)
        </>
      )}
      .
    </>
  );
}

export type LineupHeadline = { title: string; answer: ReactNode };

/** The headline before the lineup is in: say what the lineup state is instead of a loading line. */
export function pendingHeadline(lineup: ApiState<LineupRow[]>): LineupHeadline {
  const answer =
    lineup.kind === "error"
      ? `The lineup did not load: ${lineup.error.message}`
      : lineup.kind === "no_data"
        ? lineup.message
        : lineup.kind === "running"
          ? "Working out your lineup…"
          : "Reading your lineup…";
  return { title: "My team", answer };
}

/** My team's answer: who to start (or the week's result once it is final), with the projection and the chance to win
 * under it. Always the recommended objective. */
export function lineupHeadline(
  base: readonly LineupRow[],
  odds: WinProbability | null,
  week: number,
  board: readonly ScoreboardRow[] | null,
  /** Stands in for the chance to win while the simulation runs or after it failed. */
  oddsNote: ReactNode = null,
): LineupHeadline {
  const over = weekOverText(week, board);
  if (over) return { title: over, answer: "Every game is final, so there is nothing left to set." };
  if (base.length === 0) return { title: "Your lineup", answer: noProjectionsText(week) };
  const rows = rowsFor(base, odds, RECOMMENDED_OBJECTIVE);
  const h = headline(rows, odds?.summaries[RECOMMENDED_OBJECTIVE]);
  const option = optionFor(odds, OPTION_OF[RECOMMENDED_OBJECTIVE]);
  const sleeperWin = optionFor(odds, SLEEPER_NOW_OPTION)?.win_prob ?? null;
  return {
    title: startAnswer(rows, sleeperKnown(rows)),
    answer: (
      <>
        <Answer shown={option?.expected_points ?? h.shown} skillOnly={!option} win={h.win} sleeperWin={sleeperWin} option={option} />
        {oddsNote}
      </>
    ),
  };
}
