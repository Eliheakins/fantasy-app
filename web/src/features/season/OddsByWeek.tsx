import { alertLineClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import type { OddsHistoryRow, SeasonOddsRow } from "@/lib/outlookTypes";
import { useLeagueApi } from "@/lib/league";
import { NO_ODDS_ROW, mine } from "@/lib/odds";
import { oddsByWeek } from "./logic";
import { OddsByWeekChart } from "./OddsByWeekChart";
import type { SeasonEventRow } from "./types";

const METHOD =
  "Each column is the chance to make the playoffs from the last simulation run of that week. Written under a week: your trades, injuries to your starters (Sleeper's Out, IR or Doubtful, from the daily snapshots) and weeks far above your average. Not written: waiver moves, and anything before the first saved run. Every team's current odds are in the Season odds table.";
const WAITING = "Your odds by week appear after the first saved simulation run.";

function Body({ odds, history, events }: { odds: SeasonOddsRow[]; history: OddsHistoryRow[]; events: ApiState<SeasonEventRow[]> }) {
  const myRosterId = mine(odds)?.roster_id;
  if (myRosterId === undefined) return <p className="measure text-caption text-muted">{NO_ODDS_ROW}</p>;
  const weeks = oddsByWeek(history, myRosterId, events.kind === "ready" ? events.data : []);
  if (weeks.length === 0) return <p className="measure text-caption text-muted">{WAITING}</p>;
  return (
    <>
      <OddsByWeekChart weeks={weeks} />
      {events.kind === "error" && (
        <p role="alert" className={cn(alertLineClass, "mt-2")}>
          Your season events are unavailable: {events.error.message}
        </p>
      )}
    </>
  );
}

/** The Odds page's key panel: my playoff odds week by week, with my season events under their week. */
export function OddsByWeek() {
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const history = useLeagueApi("/api/leagues/{league}/odds-history");
  const events = useLeagueApi("/api/leagues/{league}/season-events");
  return (
    <Section
      variant="key"
      title="Your playoff odds by week"
      caption="Chance to make the playoffs at the end of each week's run."
      howCalculated={METHOD}
    >
      <ApiBoundary state={odds}>
        {(o) => <ApiBoundary state={history}>{(h) => <Body odds={o} history={h} events={events} />}</ApiBoundary>}
      </ApiBoundary>
    </Section>
  );
}
