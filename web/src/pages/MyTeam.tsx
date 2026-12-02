import type { ApiState } from "@/api/envelope";
import { PageHeader } from "@/components/PageHeader";
import { Pair } from "@/components/Pair";
import { DoThisNow } from "@/features/lineup/DoThisNow";
import { type LineupHeadline, lineupHeadline } from "@/features/lineup/Headline";
import type { LineupRow } from "@/features/lineup/logic";
import { SeasonOddsSection } from "@/features/lineup/SeasonOddsSection";
import { ThisWeekBars } from "@/features/lineup/ThisWeekBars";
import { readyOr, useLineup } from "@/features/lineup/useLineup";
import { useLeague } from "@/lib/league";
import { useWeek } from "@/lib/week";

/** The headline before the lineup is in: say what the lineup state is instead of a loading line. */
function pendingHeadline(lineup: ApiState<LineupRow[]>): LineupHeadline {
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

/** My team › Overview: the lineup answer, the one move to make now, then the season odds beside this week's matchup. */
export default function MyTeam() {
  const { week } = useWeek();
  const { league } = useLeague();
  const { lineup, odds, board } = useLineup(week);
  const oddsData = readyOr(odds);
  const head = lineup.kind === "ready" ? lineupHeadline(lineup.data, oddsData, week, readyOr(board)) : pendingHeadline(lineup);
  return (
    <div key={league}>
      <PageHeader title={head.title} answer={head.answer} />
      <div>
        <DoThisNow odds={oddsData} />
        <Pair>
          <SeasonOddsSection />
          <ThisWeekBars board={board} />
        </Pair>
      </div>
    </div>
  );
}
