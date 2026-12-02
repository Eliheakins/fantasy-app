import { ApiBoundary } from "@/components/ApiBoundary";
import { PageHeader } from "@/components/PageHeader";
import { Pair } from "@/components/Pair";
import { LeagueBoard, RefreshScores, useWeekScores } from "@/features/thisweek/WeekScores";
import { NO_LEAGUES_TEXT } from "@/features/thisweek/weekLogic";
import { LIVE_NOTE } from "@/lib/scoreboard";

/** Home › Scores: every matchup of the week in both leagues, the two boards side by side. */
export default function Scores() {
  const { leagues, boards, week, live, allFinal, kickoff } = useWeekScores();
  const caption = allFinal ? "Every game is final. Winners in bold." : `Every matchup in both leagues.${live ? ` ${LIVE_NOTE}` : ""}`;
  return (
    <div>
      {/* a page part, so the first section below keeps its rule (.page-part ~ .page-part in index.css) */}
      <div className="page-part">
        <PageHeader title={week ? `Scores, week ${week}` : "Scores"} subtitle={caption} actions={<RefreshScores />} />
      </div>
      <ApiBoundary state={leagues}>
        {(list) => {
          if (list.length === 0) return <p className="text-body text-muted">{NO_LEAGUES_TEXT}</p>;
          const shown = list.map((l, i) => <LeagueBoard key={l.league_key} league={l} state={boards[i]} kickoff={kickoff} />);
          const [a, b] = shown;
          return shown.length === 2 ? (
            <Pair>
              {a}
              {b}
            </Pair>
          ) : (
            <div>{shown}</div>
          );
        }}
      </ApiBoundary>
    </div>
  );
}
