import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import type { OddsHistoryRow, SeasonOddsRow } from "@/lib/outlookTypes";
import { useLeagueApi } from "@/lib/league";
import { oddsByWeek } from "./logic";
import { OddsByWeekChart } from "./OddsByWeekChart";
import type { SeasonEventRow } from "./types";

const METHOD =
  "Each column is the chance to make the playoffs from the last simulation run of that week. Written under a week: your trades, injuries to your starters (Sleeper's Out, IR or Doubtful, from the daily snapshots) and weeks far above your average. Not written: waiver moves, and anything before the first saved run. Every team's current odds are in the Season odds table.";
const WAITING = "Your odds by week appear after the first saved simulation run.";
const NO_ROW_FOR_ME = "The saved odds have no row for your team, so there is nothing to chart.";

function Body({ odds, history, events }: { odds: SeasonOddsRow[]; history: OddsHistoryRow[]; events: ApiState<SeasonEventRow[]> }) {
  const mine = odds.find((o) => o.is_me)?.roster_id;
  if (mine === undefined) return <p className="measure text-caption text-muted">{NO_ROW_FOR_ME}</p>;
  const weeks = oddsByWeek(history, mine, events.kind === "ready" ? events.data : []);
  if (weeks.length === 0) return <p className="measure text-caption text-muted">{WAITING}</p>;
  return (
    <>
      <OddsByWeekChart weeks={weeks} />
      {events.kind === "error" && (
        <p role="alert" className="mt-2 text-caption text-warning">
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
