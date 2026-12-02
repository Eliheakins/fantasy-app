import { useState } from "react";
import { type ApiState, readyOr } from "@/api/envelope";
import { Pair } from "@/components/Pair";
import type { ScoreboardRow } from "@/lib/scoreboard";
import { CloseCalls } from "./CloseCalls";
import { OPTION_OF, RECOMMENDED_OBJECTIVE, slotCalls, weekResult } from "./calls";
import { LineupStats } from "./LineupStats";
import { OtherWays } from "./OtherWays";
import { PlayerTable } from "./PlayerTables";
import {
  CAVEAT_BASE,
  CAVEAT_UNKNOWN,
  type LineupRow,
  type ObjectiveKey,
  type WinProbability,
  headline,
  lineupsDiffer,
  noProjectionsText,
  optionFor,
  rowsFor,
  sleeperKnown,
  splitLineup,
} from "./logic";

type Props = {
  base: LineupRow[];
  /** The win probabilities; until they are ready the lineup route's own rows show, with a line saying why. */
  odds: ApiState<WinProbability>;
  week: number;
  board?: ScoreboardRow[] | null;
};

/** My team › Lineup: the lineup's numbers, the close calls and Start and Bench side by side; while games are left, the
 * other ways to pick. */
export function LineupView({ base, odds: oddsState, week, board = null }: Props) {
  // a manual pick belongs to the label it was made under: when the label flips, the default returns
  const [picked, setPicked] = useState<{ key: ObjectiveKey; under: ObjectiveKey } | null>(null);
  if (base.length === 0) {
    return <p className="py-6 text-body text-muted">{noProjectionsText(week)}</p>;
  }
  const odds = readyOr(oddsState);
  const hasOdds = odds !== null && odds.options.length > 0;
  const chosen = hasOdds && lineupsDiffer(odds.comparison) && picked?.under === RECOMMENDED_OBJECTIVE ? picked.key : null;
  const objective = chosen ?? RECOMMENDED_OBJECTIVE;
  const rows = rowsFor(base, odds, objective);
  const { start, bench } = splitLineup(rows);
  const known = sleeperKnown(rows);
  const h = headline(rows, odds?.summaries[objective]);
  const result = weekResult(board);
  const final = result !== null;
  const startCaption = final
    ? "Every game is final: points scored this week."
    : "Points are for this week; the bar is the 10 to 90% range.";
  return (
    <div>
      <LineupStats
        odds={oddsState}
        final={final}
        option={optionFor(odds, OPTION_OF[objective])}
        win={hasOdds ? h.win : null}
        shown={h.shown}
        now={h.now}
        gap={h.gap}
        playoffLabel={odds?.playoff_label}
      />
      {!final && <CloseCalls calls={slotCalls(odds, objective)} rows={rows} objective={objective} />}
      <Pair>
        <PlayerTable
          title="Start"
          rows={start}
          known={known}
          final={final}
          caption={startCaption}
          howCalculated={CAVEAT_BASE + (known ? "" : CAVEAT_UNKNOWN)}
        />
        <PlayerTable
          title="Bench"
          rows={bench}
          known={known}
          final={final}
          caption={bench.length === 0 ? "Nobody on the bench." : undefined}
        />
      </Pair>
      {hasOdds && !final && (
        <OtherWays odds={odds} objective={objective} chosen={chosen} onPick={(key) => setPicked({ key, under: RECOMMENDED_OBJECTIVE })} />
      )}
    </div>
  );
}
