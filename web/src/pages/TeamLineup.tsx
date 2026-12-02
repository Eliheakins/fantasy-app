import { ApiBoundary } from "@/components/ApiBoundary";
import { PageHeader } from "@/components/PageHeader";
import { LineupView } from "@/features/lineup/LineupView";
import { readyOr } from "@/api/envelope";
import { useLineup } from "@/features/lineup/useLineup";
import { useLeague } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";
import { useWeek } from "@/lib/week";

/** My team › Lineup: the week's lineup in numbers, close calls, Start and Bench, and the other ways to pick. */
export default function TeamLineup() {
  const { league } = useLeague();
  const { week } = useWeek();
  const { team } = useTeam();
  const { lineup, odds, board } = useLineup(week);
  return (
    <div>
      <PageHeader title="Lineup" visuallyHidden />
      <ApiBoundary state={lineup}>
        {(base) => (
          <LineupView
            key={`${league}|${team}|${week}`}
            base={base}
            odds={readyOr(odds)}
            week={week}
            board={readyOr(board)}
            simulating={odds.kind === "running"}
            oddsError={odds.kind === "error" ? odds.error.message : null}
          />
        )}
      </ApiBoundary>
    </div>
  );
}
