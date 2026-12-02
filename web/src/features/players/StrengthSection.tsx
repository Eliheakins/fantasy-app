import type { ReactNode } from "react";
import { ApiBoundary, NoData } from "@/components/ApiBoundary";
import { type Column, ResponsiveTable } from "@/components/ResponsiveTable";
import { Section } from "@/components/Section";
import { StatStrip } from "@/components/StatStrip";
import { barFraction } from "@/features/season/league/logic";
import { HBar } from "@/features/season/league/PowerRankings";
import { useLeagueApi } from "@/lib/league";
import { useWho } from "@/lib/who";
import { rankText, sortByPosition, type StrengthRow, strengthStats } from "./strength";

const STRENGTH_METHOD =
  "Points a week the best lineup gains over a stand-in free agent at each position. The stand-in is the third-best or so free agent at the position, since the top ones are the adds. Thin positions are where an add helps; deep ones are where a trade can come from. Bars start at 0 and scale to the biggest position.";
const NO_POSITIONS = "No position strength yet. It appears after the next data refresh.";

/** The shared shell: "Where your roster is strong or thin" (the viewed team's name when it is not mine), the method, the
 * strength fetch and its empty line; `children` draws the rows. */
function StrengthShell({ caption, children }: { caption: string; children: (rows: readonly StrengthRow[]) => ReactNode }) {
  const owner = useWho().your;
  const state = useLeagueApi("/api/leagues/{league}/strength");
  return (
    <Section title={`Where ${owner} roster is strong or thin`} caption={caption} howCalculated={STRENGTH_METHOD}>
      <ApiBoundary state={state}>{(rows) => (rows.length === 0 ? <NoData message={NO_POSITIONS} /> : children(rows))}</ApiBoundary>
    </Section>
  );
}

/** My team › Roster: the same strength data as one key number per position. */
export function StrengthStrip() {
  return (
    <StrengthShell caption="Your starters at each position against a stand-in free agent.">
      {(rows) => <StatStrip items={strengthStats(rows)} />}
    </StrengthShell>
  );
}

const strengthColumns = (max: number): Column<StrengthRow>[] => [
  { label: "Position", role: "primary", render: (r) => r.position },
  {
    label: "Points a week over a free agent",
    render: (r) => (
      <span className="flex items-center gap-2 tabular-nums">
        <span className="w-10 text-right">{r.vor_per_week.toFixed(1)}</span>
        <span className="w-16 sm:w-32">
          <HBar fraction={barFraction(r.vor_per_week, max)} label={`${r.vor_per_week.toFixed(1)} points a week`} />
        </span>
      </span>
    ),
  },
  { label: "League rank", numeric: true, render: rankText },
];

/** Each position's points over a free agent, as a bar scaled to the biggest, and its league rank. */
function StrengthTable({ rows }: { rows: readonly StrengthRow[] }) {
  const sorted = sortByPosition(rows);
  const max = Math.max(0, ...sorted.map((r) => r.vor_per_week));
  return <ResponsiveTable caption="Strength by position" columns={strengthColumns(max)} rows={sorted} rowKey={(r) => r.position} />;
}

/** Adds & trades › Trades: where the viewed roster is deep (a trade can come from there) or thin (the need). */
export function StrengthSection() {
  return (
    <StrengthShell caption="A low rank is a deep position, where a trade can come from. A high rank is thin: that is the need.">
      {(rows) => <StrengthTable rows={rows} />}
    </StrengthShell>
  );
}
