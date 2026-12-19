import { sideName } from "@/lib/scoreboard";
import { PlayerLink } from "@/components/PlayerLink";
import { type Column, ResponsiveTable } from "@/components/ResponsiveTable";
import { mine, oddsPercent } from "@/lib/odds";
import { Delta, ExplainDelta, NOISE_PERCENT, NOISE_POINTS, NOISE_WINS, formatNumber, toPoints } from "@/viz";
import { StatStrip } from "@/components/StatStrip";
import { barSpan, lastWeekStat, maxAbsDiff, oddsComparison } from "./logic";
import type { DigestData, OddsChangeRow, ProjectionMissRow } from "@/lib/digestTypes";

const BAR_HALF = 60;
const BAR_HEIGHT = 10;
const NO_VALUE = "–";

const SINCE_WHAT = { playoffs: "Chance to make the playoffs", title: "Chance to win the title" } as const;

/** "−30.5 pp since week 8" for the playoff or the title chance, or that there is no earlier run to compare with. */
export function OddsSince({ row, of }: { row: OddsChangeRow; of: keyof typeof SINCE_WHAT }) {
  const pp = toPoints(of === "title" ? row.d_title : row.d_playoffs);
  if (pp === null || row.prev_as_of_week === null) return <>{NO_EARLIER}</>;
  return (
    <>
      <ExplainDelta
        points={pp}
        noise={NOISE_PERCENT}
        why={`${SINCE_WHAT[of]} in the latest run (week ${row.as_of_week}) minus the last run of week ${row.prev_as_of_week}. Percentage points.`}
      />{" "}
      pp since week {row.prev_as_of_week}
    </>
  );
}

/** Last week in key numbers: the result, my playoff odds (title odds in the playoffs) and their change, the bench points
 * left and the luck. */
export function LastWeekStrip({ data, playoffs = false }: { data: DigestData; playoffs?: boolean }) {
  const row = data.last_week;
  const odds = mine(data.odds_change);
  const of = playoffs ? "title" : "playoffs";
  return (
    <StatStrip
      items={[
        lastWeekStat(row, data.ideas.current_week),
        {
          label: playoffs ? "Title odds" : "Playoff odds",
          value: odds ? oddsPercent(playoffs ? odds.p_title : odds.p_playoffs) : NO_VALUE,
          sub: odds ? <OddsSince row={odds} of={of} /> : "No simulation run yet",
        },
        {
          label: "Bench points left",
          value: row?.bench_points_left == null ? NO_VALUE : formatNumber(row.bench_points_left),
          sub: "best lineup minus started",
        },
        { label: "Luck", value: row?.luck == null ? NO_VALUE : <Delta points={row.luck} noise={NOISE_WINS} />, sub: "wins, that week" },
      ]}
    />
  );
}

function DiffBar({ diff, max }: { diff: number | null; max: number }) {
  const span = barSpan(diff, max, BAR_HALF);
  return (
    <svg aria-hidden width={BAR_HALF * 2} height={BAR_HEIGHT} className="max-w-full shrink-0">
      <rect width={BAR_HALF * 2} height={BAR_HEIGHT} rx={2} className="fill-line" opacity={0.4} />
      {span && <rect x={span.x} width={span.width} height={BAR_HEIGHT} rx={2} className="fill-faint" />}
      <line x1={BAR_HALF} x2={BAR_HALF} y1={0} y2={BAR_HEIGHT} className="stroke-ink" strokeWidth={1.5} />
    </svg>
  );
}

function columns(max: number): Column<ProjectionMissRow>[] {
  return [
    {
      label: "Player",
      role: "primary",
      // no name: the id as plain text
      render: (r) => (
        <PlayerLink gsisId={r.full_name ? r.gsis_id : null} name={r.full_name ?? r.gsis_id} position={r.position} showPosition />
      ),
    },
    { label: "Points", numeric: true, render: (r) => formatNumber(r.points) },
    { label: "Projection", numeric: true, render: (r) => (r.projection === null ? "no projection" : formatNumber(r.projection)) },
    {
      label: "Points minus projection",
      numeric: true,
      render: (r) => (r.diff === null ? "–" : <Delta points={r.diff} noise={NOISE_POINTS} />),
    },
    {
      label: "Bar (left under, right over)",
      render: (r) => <DiffBar diff={r.diff} max={max} />,
    },
  ];
}

/** Starters against their saved projection. The bar sits beside the signed number; it never carries the meaning alone. */
export function Performance({ rows }: { rows: readonly ProjectionMissRow[] }) {
  if (rows.length === 0) return <p className="text-body text-muted">No starters were scored last week.</p>;
  const compared = rows.some((r) => r.diff !== null);
  const shown = compared ? columns(maxAbsDiff(rows)) : columns(0).slice(0, 2); // player and points only
  return (
    <>
      {!compared && (
        <p className="mb-2 text-body text-muted">
          No saved projections for this week, so there is nothing to compare. Projections were first saved in week 7.
        </p>
      )}
      <ResponsiveTable caption="Starters: points against projection" columns={shown} rows={rows} rowKey={(r) => r.gsis_id} />
    </>
  );
}

const NO_EARLIER = "no earlier run";

function Change({ fraction }: { fraction: number | null }) {
  const pp = toPoints(fraction);
  return pp === null ? <span className="text-muted">{NO_EARLIER}</span> : <Delta points={pp} noise={NOISE_PERCENT} />;
}

const PLAYOFF_COLUMNS: Column<OddsChangeRow>[] = [
  { label: "Playoff odds", numeric: true, render: (r) => oddsPercent(r.p_playoffs) },
  { label: "Playoff change (% pts)", numeric: true, render: (r) => <Change fraction={r.d_playoffs} /> },
];
const TITLE_COLUMNS: Column<OddsChangeRow>[] = [
  { label: "Title odds", numeric: true, render: (r) => oddsPercent(r.p_title) },
  { label: "Title change (% pts)", numeric: true, render: (r) => <Change fraction={r.d_title} /> },
];

type OddsChangeProps = { rows: readonly OddsChangeRow[]; mineLabel: boolean; playoffs?: boolean };

/** Every team's odds against the earlier run; the playoff columns go once the playoffs start. */
export function OddsChange({ rows, mineLabel, playoffs = false }: OddsChangeProps) {
  const cmp = oddsComparison(rows);
  if (cmp === null) return <p className="text-body text-muted">No simulation runs saved yet. They appear after the next data refresh.</p>;
  return (
    <>
      <p className="mb-2 text-caption text-muted">
        {cmp.previous === null
          ? `Latest run is for week ${cmp.latest}; there is no earlier week's run to compare with yet.`
          : `Latest run (week ${cmp.latest}) against the last run of week ${cmp.previous}.`}
      </p>
      <ResponsiveTable
        caption="Season odds and change since the earlier run"
        columns={[
          { label: "Team", role: "primary", render: (r) => (mineLabel ? sideName(r) : r.team_name) },
          ...(playoffs ? [] : PLAYOFF_COLUMNS),
          ...TITLE_COLUMNS,
        ]}
        rows={rows}
        rowKey={(r) => String(r.roster_id)}
        isStrong={(r) => r.is_me}
      />
    </>
  );
}
