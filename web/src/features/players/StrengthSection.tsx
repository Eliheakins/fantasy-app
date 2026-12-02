import { possessive } from "@/lib/text";
import { ApiBoundary, NoData } from "@/components/ApiBoundary";
import { type Column, ResponsiveTable } from "@/components/ResponsiveTable";
import { Section } from "@/components/Section";
import { StatStrip } from "@/components/StatStrip";
import { barFraction } from "@/features/season/league/logic";
import { HBar } from "@/features/season/league/PowerRankings";
import { useLeagueApi } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";
import { rankText, sortByPosition, type StrengthRow, strengthStats } from "./strength";

const STRENGTH_METHOD =
  "Points a week the best lineup gains over a stand-in free agent at each position. The stand-in is the third-best or so free agent at the position, since the top ones are the adds. Thin positions are where an add helps; deep ones are where a trade can come from. Bars start at 0 and scale to the biggest position.";
const NO_POSITIONS = "No position strength yet. It appears after the next data refresh.";

/** "Where your roster is strong or thin", with the viewed team's name when it is not mine. */
function useStrengthTitle(): string {
  const { viewed } = useTeam();
  const owner = viewed?.team_name ? possessive(viewed.team_name) : "your";
  return `Where ${owner} roster is strong or thin`;
}

/** My team › Roster: the same strength data as one key number per position. */
export function StrengthStrip() {
  const state = useLeagueApi("/api/leagues/{league}/strength");
  return (
    <Section
      title={useStrengthTitle()}
      caption="Your starters at each position against a stand-in free agent."
      howCalculated={STRENGTH_METHOD}
    >
      <ApiBoundary state={state}>
        {(rows) => (rows.length === 0 ? <NoData message={NO_POSITIONS} /> : <StatStrip items={strengthStats(rows)} />)}
      </ApiBoundary>
    </Section>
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
  const state = useLeagueApi("/api/leagues/{league}/strength");
  return (
    <Section
      title={useStrengthTitle()}
      caption="A low rank is a deep position, where a trade can come from. A high rank is thin: that is the need."
      howCalculated={STRENGTH_METHOD}
    >
      <ApiBoundary state={state}>
        {(rows) => (rows.length === 0 ? <NoData message={NO_POSITIONS} /> : <StrengthTable rows={rows} />)}
      </ApiBoundary>
    </Section>
  );
}
