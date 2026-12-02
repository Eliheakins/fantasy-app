import type { ReactNode } from "react";
import { alertLineClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { type ApiState, readyOr } from "@/api/envelope";
import { PageHeader } from "@/components/PageHeader";
import { Pair } from "@/components/Pair";
import { DoThisNow } from "@/features/lineup/DoThisNow";
import { type LineupHeadline, lineupHeadline } from "@/features/lineup/Headline";
import { type LineupRow, type WinProbability, oddsErrorText } from "@/features/lineup/logic";
import { TeamOddsSection } from "@/features/lineup/TeamOddsSection";
import { MatchupBars } from "@/features/lineup/MatchupBars";
import { useLineup } from "@/features/lineup/useLineup";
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

/** The line under the answer while the chance to win is missing: still simulating, or failed. */
function oddsNote(odds: ApiState<WinProbability>): ReactNode {
  if (odds.kind === "running")
    return (
      <span role="status" className="block text-caption text-muted">
        Win chances are still being simulated…
      </span>
    );
  if (odds.kind === "error")
    return (
      <span role="alert" className={cn(alertLineClass, "block")}>
        {oddsErrorText(odds.error.message)}
      </span>
    );
  return null;
}

/** My team › Overview: the lineup answer, the one move to make now, then the season odds beside this week's matchup. */
export default function MyTeam() {
  const { week } = useWeek();
  const { league } = useLeague();
  const { lineup, odds, board } = useLineup(week);
  const oddsData = readyOr(odds);
  const head =
    lineup.kind === "ready" ? lineupHeadline(lineup.data, oddsData, week, readyOr(board), oddsNote(odds)) : pendingHeadline(lineup);
  return (
    <div key={league}>
      <PageHeader title={head.title} answer={head.answer} />
      <DoThisNow odds={oddsData} />
      <Pair>
        <TeamOddsSection />
        <MatchupBars board={board} />
      </Pair>
    </div>
  );
}
