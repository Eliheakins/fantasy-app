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

/** "−30.5 pp since week 8", or that there is no earlier run to compare with. */
export function PlayoffSince({ row }: { row: OddsChangeRow }) {
  const pp = toPoints(row.d_playoffs);
  if (pp === null || row.prev_as_of_week === null) return <>{NO_EARLIER}</>;
  return (
    <>
      <ExplainDelta
        points={pp}
        noise={NOISE_PERCENT}
        why={`Chance to make the playoffs in the latest run (week ${row.as_of_week}) minus the last run of week ${row.prev_as_of_week}. Percentage points.`}
      />{" "}
      pp since week {row.prev_as_of_week}
    </>
  );
}

/** Last week in key numbers: the result, my playoff odds and their change, the bench points left and the luck. */
export function LastWeekStrip({ data }: { data: DigestData }) {
  const row = data.last_week;
  const odds = mine(data.odds_change);
  return (
    <StatStrip
      items={[
        lastWeekStat(row, data.ideas.current_week),
        {
          label: "Playoff odds",
          value: odds ? oddsPercent(odds.p_playoffs) : NO_VALUE,
          sub: odds ? <PlayoffSince row={odds} /> : "No simulation run yet",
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
      render: (r) => (
        <>
          {r.full_name ? <PlayerLink gsisId={r.gsis_id} name={r.full_name} position={r.position} /> : r.gsis_id}{" "}
          <span className="text-caption font-normal text-muted">{r.position}</span>
        </>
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

const ODDS_COLUMNS: Column<OddsChangeRow>[] = [
  { label: "Team", role: "primary", render: (r) => sideName(r) },
  { label: "Playoff odds", numeric: true, render: (r) => oddsPercent(r.p_playoffs) },
  { label: "Playoff change (% pts)", numeric: true, render: (r) => <Change fraction={r.d_playoffs} /> },
  { label: "Title odds", numeric: true, render: (r) => oddsPercent(r.p_title) },
  { label: "Title change (% pts)", numeric: true, render: (r) => <Change fraction={r.d_title} /> },
];

export function OddsChange({ rows, mineLabel }: { rows: readonly OddsChangeRow[]; mineLabel: boolean }) {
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
        columns={mineLabel ? ODDS_COLUMNS : ODDS_COLUMNS.map((c, i) => (i === 0 ? { ...c, render: (r: OddsChangeRow) => r.team_name } : c))}
        rows={rows}
        rowKey={(r) => String(r.roster_id)}
        isStrong={(r) => r.is_me}
      />
    </>
  );
}
