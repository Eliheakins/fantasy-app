import type { ReactNode } from "react";
import { Section } from "@/components/Section";
import { RadioGroup } from "@/components/RadioGroup";
import { useWho } from "@/lib/who";
import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { phaseOf, usePhaseRow } from "@/features/effects/phase";
import { useLeagueApi } from "@/lib/league";
import { LEAGUE_TABLES, type LeagueTable, REGULAR_SEASON_TABLES } from "./logic";
import { GradesTable, LuckTable } from "./LuckAndGrades";
import { PowerRankings, ScheduleStrength } from "./PowerRankings";
import { PositionalStrength } from "./PositionalStrength";
import { WhatIf } from "./WhatIf";

type RowsProps<T> = {
  state: ApiState<T[]>;
  title: string;
  caption: string;
  howCalculated?: ReactNode;
  children: (rows: T[]) => ReactNode;
};

/** A table section that loads on its own; an empty result says so instead of vanishing. */
function Rows<T>({ state, title, caption, howCalculated, children }: RowsProps<T>) {
  return (
    <Section title={title} caption={caption} howCalculated={howCalculated}>
      <ApiBoundary state={state}>
        {(rows) => (rows.length === 0 ? <p className="text-body text-muted">Nothing to show yet.</p> : children(rows))}
      </ApiBoundary>
    </Section>
  );
}

function PowerTable() {
  return (
    <Rows
      state={useLeagueApi("/api/leagues/{league}/power-rankings")}
      title="Power rankings"
      caption="Each team's expected score this week, from its best lineup."
      howCalculated="The week in progress counts points already scored. The bar is drawn from zero, so the gaps look smaller than the points."
    >
      {(rows) => <PowerRankings rows={rows} />}
    </Rows>
  );
}

function ScheduleTable() {
  return (
    <Rows
      state={useLeagueApi("/api/leagues/{league}/power-rankings")}
      title="Remaining schedule strength"
      caption="The average expected score of the opponents a team still plays. Rank 1 is the toughest schedule."
      howCalculated="Playoff odds are shown beside it for reference only; the schedule is one input to them, not the whole story."
    >
      {(rows) => <ScheduleStrength rows={rows} />}
    </Rows>
  );
}

function PositionalTable() {
  return (
    <Rows
      state={useLeagueApi("/api/leagues/{league}/team-grades")}
      title="Positional strength"
      caption="Points per week above a free agent, from the best lineup, graded by league rank. Tap a grade for the split."
      howCalculated="Bar length is the starters' points per week above a free-agent stand-in. Grades follow league rank: top fifth A, bottom fifth F. Weighted 75% starters, 25% bench depth."
    >
      {(r) => <PositionalStrength rows={r} />}
    </Rows>
  );
}

function LuckSection() {
  return (
    <Rows
      state={useLeagueApi("/api/leagues/{league}/luck")}
      title="Luck and all-play"
      caption="Luck is actual wins minus the wins the all-play record predicts. A plus means more wins than the team earned."
      howCalculated="All-play counts each week against every other team's score. Completed weeks only."
    >
      {(r) => <LuckTable rows={r} />}
    </Rows>
  );
}

function EfficiencySection() {
  return (
    <Rows
      state={useLeagueApi("/api/leagues/{league}/manager-grades")}
      title="Lineup efficiency"
      caption="Points started as a share of the best lineup that was on the roster, in hindsight."
      howCalculated="Completed weeks only. Best possible is the highest score the roster could have started each week."
    >
      {(r) => <GradesTable rows={r} />}
    </Rows>
  );
}

function WhatIfSection() {
  const owner = useWho().your;
  return (
    <Section
      title="What if"
      caption={`How ${owner} playoff and title odds change if one side of a matchup wins, in percentage points (pp).`}
    >
      <WhatIf />
    </Section>
  );
}

/** Each table loads only while it is shown. */
const BODIES: Record<LeagueTable, ReactNode> = {
  power: <PowerTable />,
  schedule: <ScheduleTable />,
  positional: <PositionalTable />,
  luck: <LuckSection />,
  efficiency: <EfficiencySection />,
  whatif: <WhatIfSection />,
};

type Props = {
  /** The table shown (`?table=`, read by the page). */
  table: LeagueTable;
  onTable: (next: LeagueTable) => void;
};

/** Every team in the league, one table at a time, picked with a segmented control. Once my playoffs start the
 * regular-season tables (schedule strength, what if) go, and a link to one shows power rankings. */
export function LeagueTables({ table, onTable }: Props) {
  const playoffs = phaseOf(usePhaseRow()) !== "season";
  const options = playoffs ? LEAGUE_TABLES.filter((t) => !REGULAR_SEASON_TABLES.includes(t.key)) : LEAGUE_TABLES;
  const shown = options.some((t) => t.key === table) ? table : "power";
  return (
    <div className="page-part">
      <RadioGroup look="capsule" label="League table" options={options} value={shown} onChange={onTable} className="mb-5" />
      <div>{BODIES[shown]}</div>
    </div>
  );
}
