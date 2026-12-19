import { readyOr } from "@/api/envelope";
import { PageHeader } from "@/components/PageHeader";
import { Pair } from "@/components/Pair";
import { DoThisNow } from "@/features/lineup/DoThisNow";
import { lineupHeadline, pendingHeadline } from "@/features/lineup/Headline";
import { OddsNote } from "@/features/lineup/OddsNote";
import { TeamOddsSection } from "@/features/lineup/TeamOddsSection";
import { MatchupBars } from "@/features/lineup/MatchupBars";
import { useLineup } from "@/features/lineup/useLineup";
import { usePhaseRow } from "@/features/effects/phase";
import { useLeague } from "@/lib/league";
import { useWeek } from "@/lib/week";

/** My team › Overview: the lineup answer, the one move to make now, then the season odds beside this week's matchup. */
export default function MyTeam() {
  const { week } = useWeek();
  const { league } = useLeague();
  const playoffLabel = usePhaseRow()?.playoff_label;
  const { lineup, odds, board } = useLineup(week);
  const oddsData = readyOr(odds);
  const head =
    lineup.kind === "ready"
      ? lineupHeadline(lineup.data, oddsData, week, readyOr(board), <OddsNote odds={odds} />)
      : pendingHeadline(lineup);
  return (
    <div key={league}>
      <PageHeader title={head.title} answer={head.answer} />
      <DoThisNow odds={oddsData} />
      <Pair>
        <TeamOddsSection />
        <MatchupBars board={board} none={playoffLabel ?? undefined} />
      </Pair>
    </div>
  );
}
