import type { League } from "@/api/types";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Pair } from "@/components/Pair";
import { Section } from "@/components/Section";
import { actionGain, actionSentence } from "@/features/lineup/actions";
import { phaseOf } from "@/features/effects/phase";
import { SinceLine } from "@/features/thisweek/SinceLine";
import { useLeagueApi } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";
import { Delta } from "@/viz";
import { AsOf, Ideas } from "./Ideas";
import { nextLineupAction } from "./logic";
import { LastWeekStrip, OddsChange, Performance } from "./Results";
import { Watch } from "./Watch";
import type { DigestData } from "@/lib/digestTypes";

/** The digest sections' "How this is calculated" notes. */
const PERFORMANCE_METHOD =
  "The projection is the last one saved for the player that week, from the learned or baseline model set in config, before the Sleeper blend and injury adjustments. It is not the number the app showed. Projections were only saved from week 7, so earlier weeks have none. The bar starts at the centre line: left is under the projection, right is over, scaled to the biggest miss.";
const ODDS_CHANGE_METHOD =
  "Each refresh saves a run. Several refreshes in one week count once, as the last of that week. With no earlier week saved, the change reads 'no earlier run', not zero.";
const WATCH_METHOD =
  "A player is listed when his offensive snap share over the last 3 games is at least 15 points below the 3 games before, when his FantasyCalc value fell at least 15% in 30 days (values of 500 or more), or when he has an injury status. These are facts to check, not forecasts: nothing here has been tested to predict a miss, and the projections already use snaps and injuries.";
const WAIVERS_METHOD =
  "Each add is simulated against the player it would replace, over the rest of the season. Changes inside the simulation error show as ~.";
const TRADES_METHOD = "Found over every roster in the league, so they are saved at refresh rather than found when the page opens.";

/** "Next lineup action: Start A over B +3.0 points", or that nothing needs changing. */
function NextAction() {
  const actions = useLeagueApi("/api/leagues/{league}/actions", { stored_adds: true });
  return (
    <ApiBoundary state={actions}>
      {(rows) => {
        const next = nextLineupAction(rows);
        const gain = next && actionGain(next);
        return (
          <p>
            Next lineup action:{" "}
            {next === null ? (
              "nothing to change right now."
            ) : (
              <>
                <span>{actionSentence(next.text)}</span>
                {gain !== null && (
                  <span className="whitespace-nowrap">
                    {" "}
                    <Delta points={gain} /> points
                  </span>
                )}
              </>
            )}
          </p>
        );
      }}
    </ApiBoundary>
  );
}

/** Last week in key numbers, what changed since the last visit (your own team only) and the next lineup action. */
function LastWeek({ data, league, playoffs }: { data: DigestData; league: League | null; playoffs: boolean }) {
  const { team } = useTeam();
  return (
    <section aria-label="Last week in numbers" className="page-part">
      <LastWeekStrip data={data} playoffs={playoffs} />
      <div className="measure mt-4 space-y-1 text-note text-label">
        {/* the stored visit and the odds it compares are your own team's: another team's view shows neither */}
        {league && team === null && (
          <p>
            <SinceLine league={league} />
          </p>
        )}
        <NextAction />
      </div>
    </section>
  );
}

function Body({ data, league }: { data: DigestData; league: League | null }) {
  const { viewed } = useTeam();
  const lastWeek = data.last_week?.week;
  const playoffs = phaseOf(league ?? undefined) !== "season";
  return (
    <div>
      <LastWeek data={data} league={league} playoffs={playoffs} />
      <Pair>
        <Section
          title="Against projection"
          caption={`Starters${lastWeek ? ` in week ${lastWeek}` : ""}, skill positions: points scored minus the projection saved before the game.`}
          howCalculated={PERFORMANCE_METHOD}
        >
          <Performance rows={data.performance} />
        </Section>
        <Section
          title="Season odds change"
          caption={`${playoffs ? "Title odds" : "Playoff and title odds"} in the latest run against the last run of an earlier week, in percentage points.`}
          howCalculated={ODDS_CHANGE_METHOD}
        >
          <OddsChange rows={data.odds_change} mineLabel={viewed === null} playoffs={playoffs} />
        </Section>
      </Pair>
      <Section
        title="Players to watch"
        caption="Your players whose role or market value is falling, or who carry an injury flag, biggest rest-of-season projection first."
        howCalculated={WATCH_METHOD}
      >
        <Watch rows={data.watch} />
      </Section>
      <Pair>
        <Section
          title="Top waiver adds"
          caption="Free agents who add the most points over the rest of the season, from the last refresh."
          howCalculated={WAIVERS_METHOD}
        >
          <AsOf info={data.ideas} />
          <Ideas kind="waiver" rows={data.waivers} info={data.ideas} playoffs={playoffs} />
        </Section>
        <Section
          title="Trade ideas"
          caption="Trades that fill both teams' positions of need, from the last refresh."
          howCalculated={TRADES_METHOD}
        >
          <Ideas kind="trade" rows={data.trades} info={data.ideas} />
        </Section>
      </Pair>
    </div>
  );
}

/** My team › Since last look, for the selected league: last week in numbers with what changed since the last visit and
 * the next lineup action, then the digest's sections. Every number comes from the digest route. */
export function DigestView({ league = null }: { league?: League | null }) {
  const digest = useLeagueApi("/api/leagues/{league}/digest");
  return <ApiBoundary state={digest}>{(data) => <Body data={data} league={league} />}</ApiBoundary>;
}
