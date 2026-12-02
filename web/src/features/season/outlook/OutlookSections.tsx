import type { ReactNode } from "react";
import type { ApiState } from "@/api/envelope";
import { ApiBoundary, NoData } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import { useLeagueApi, usePlayoffTeams } from "@/lib/league";
import { capitalize, useWho } from "@/lib/who";
import { BracketSection } from "./BracketSection";
import { seedCaption } from "./logic";
import { OddsTable } from "./OddsTable";
import { ScheduleTable } from "./ScheduleTable";
import { SeedChart } from "./SeedChart";

/** Optional blocks show only when they have rows; an error says so. */
function Optional<T>({ state, children }: { state: ApiState<T[]>; children: (rows: T[]) => ReactNode }) {
  if (state.kind === "error") {
    return (
      <p role="alert" className="page-part text-caption text-warning">
        Could not load this section: {state.error.message}
      </p>
    );
  }
  if (state.kind !== "ready" || state.data.length === 0) return null;
  return <>{children(state.data)}</>;
}

const ODDS_METHOD =
  "Simulated rest of season, 20,000 runs, assuming current rosters: no waiver moves, trades or new injuries beyond the usual spread of game outcomes. Kicker and defense use each team's own projection.";
const SCHEDULE_METHOD =
  "Expected points are each team's best lineup this week, with each team's own kicker and defense projection. The win chance is a quick normal approximation, not the full simulation.";

/** Every team's odds, ranked by the chance to make the playoffs, with a bar for it. */
export function SeasonOddsSection() {
  const who = useWho();
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  return (
    <Section title="Season odds" caption="Ranked by chance to make the playoffs." howCalculated={ODDS_METHOD}>
      <ApiBoundary state={odds}>
        {(rows) =>
          rows.length === 0 ? (
            <NoData />
          ) : (
            <div className="max-w-4xl">
              <OddsTable rows={rows} who={who} />
            </div>
          )
        }
      </ApiBoundary>
    </Section>
  );
}

/** The chance of each regular-season seed. */
export function SeedSection() {
  const who = useWho();
  const playoffTeams = usePlayoffTeams();
  const seeds = useLeagueApi("/api/leagues/{league}/seeds");
  return (
    <Optional state={seeds}>
      {(rows) => (
        <Section title={who.name ? `Where ${who.name} finishes` : "Where you finish"} caption={seedCaption(playoffTeams)}>
          <SeedChart rows={rows} playoffTeams={playoffTeams} />
        </Section>
      )}
    </Optional>
  );
}

/** The weeks left: each side's best-lineup points and the chance to win, as a bar. */
export function ScheduleSection() {
  const who = useWho();
  const schedule = useLeagueApi("/api/leagues/{league}/schedule");
  return (
    <Optional state={schedule}>
      {(rows) => (
        <Section
          title={`${capitalize(who.your)} remaining schedule`}
          caption="Best-lineup points each side, and the chance to win."
          howCalculated={SCHEDULE_METHOD}
        >
          <div className="max-w-4xl">
            <ScheduleTable rows={rows} who={who} />
          </div>
        </Section>
      )}
    </Optional>
  );
}

/** The playoff bracket with my team marked; nothing until Sleeper has set it. */
export function MyBracket() {
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const myRosterId = odds.kind === "ready" ? (odds.data.find((r) => r.is_me)?.roster_id ?? null) : null;
  return <BracketSection myRosterId={myRosterId} />;
}
