import type { ReactNode } from "react";
import { type ApiState, readyOr } from "@/api/envelope";
import { ApiBoundary, NoData, StateLine } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import { useLeagueApi, usePlayoffTeams } from "@/lib/league";
import { mine } from "@/lib/odds";
import { capitalize, useWho } from "@/lib/who";
import { BracketSection } from "./BracketSection";
import { seedCaption } from "./logic";
import { OddsTable } from "./OddsTable";
import { ScheduleTable } from "./ScheduleTable";
import { SeedChart } from "./SeedChart";

/** Optional blocks (seeds, bracket) show only when they have rows; an error says so. */
function Optional<T>({ state, what, children }: { state: ApiState<T[]>; what: string; children: (rows: T[]) => ReactNode }) {
  if (state.kind === "error") return <StateLine state={state} what={what} className="page-part" />;
  if (state.kind !== "ready" || state.data.length === 0) return null;
  return <>{children(state.data)}</>;
}

const ODDS_METHOD =
  "Simulated rest of season, 20,000 runs, assuming current rosters: no waiver moves, trades or new injuries beyond the usual spread of game outcomes. Kicker and defense use each team's own projection.";
const SCHEDULE_METHOD =
  "Expected points are each team's best lineup this week, with each team's own kicker and defense projection. The win chance is a quick normal approximation, not the full simulation.";

/** Every team's odds, ranked by the chance to make the playoffs (to win the title in the playoffs), with a bar for it. */
export function SeasonOddsSection({ playoffs = false }: { playoffs?: boolean }) {
  const who = useWho();
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const caption = `Ranked by chance to ${playoffs ? "win the title" : "make the playoffs"}.`;
  return (
    <Section title={playoffs ? "Title odds" : "Season odds"} caption={caption} howCalculated={ODDS_METHOD}>
      <ApiBoundary state={odds}>
        {(rows) => (rows.length === 0 ? <NoData /> : <OddsTable rows={rows} who={who} playoffs={playoffs} />)}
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
    <Optional state={seeds} what="the seed chances">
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
  // no weeks left: the section goes, as the season is over
  if (schedule.kind === "ready" && schedule.data.length === 0) return null;
  return (
    <Section
      title={`${capitalize(who.your)} remaining schedule`}
      caption="Best-lineup points each side, and the chance to win."
      howCalculated={SCHEDULE_METHOD}
    >
      <ApiBoundary state={schedule}>{(rows) => <ScheduleTable rows={rows} who={who} />}</ApiBoundary>
    </Section>
  );
}

/** The playoff bracket with my team marked; nothing until Sleeper has set it. */
export function MyBracket() {
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const myRosterId = mine(readyOr(odds) ?? [])?.roster_id ?? null;
  return <BracketSection myRosterId={myRosterId} />;
}
