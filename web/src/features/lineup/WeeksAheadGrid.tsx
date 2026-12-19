import { Link } from "react-router";
import { ScrollRegion } from "@/components/ScrollRegion";
import type { components } from "@/api/schema";
import { formatNumber } from "@/viz";
import { navSearch, type PageUrl } from "@/components/nav/links";
import { compactLinkClass, warnChipClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import type { PagePath } from "@/nav";

export type LineupGrid = components["schemas"]["LineupGrid"];
type GridRow = components["schemas"]["GridRow"];
type Flag = NonNullable<GridRow["flag"]>;

const FLAG_TEXT: Record<Flag, { label: string; reason: string }> = {
  bye: { label: "Bye", reason: "the best player for this slot is on a bye" },
  out: { label: "Out", reason: "the starter is out or on IR" },
  weak: { label: "Weak", reason: "a free agent would score more" },
};
const POSITION_SLOTS = new Set(["QB", "RB", "WR", "TE", "K", "DEF"]);
const WAIVERS: PagePath = "/moves/waivers";
const CELL = "min-w-[104px] border-r border-b border-track px-2.5 py-2 align-top text-note last:border-r-0";
/** Playoff weeks get the mine tint, so the weeks that decide the title stand out. */
const playoffTint = (grid: LineupGrid, week: number): string => (grid.playoff_weeks.includes(week) ? "bg-mine" : "");

/** Waivers filtered to the slot's position, keeping league, team and week; a flex slot has no single position, so it
 * opens all adds. */
function movesHref(here: PageUrl, slot: string): string {
  const search = new URLSearchParams(navSearch(WAIVERS, here.search, here.pathname));
  if (POSITION_SLOTS.has(slot)) search.set("pos", slot);
  const text = search.toString();
  return text ? `${WAIVERS}?${text}` : WAIVERS;
}

function Cell({ row, here }: { row: GridRow; here: PageUrl }) {
  const flag = row.flag ? FLAG_TEXT[row.flag] : null;
  return (
    <>
      <div className="font-medium">{row.full_name ?? "No player"}</div>
      <div className="tabular-nums text-muted">{formatNumber(row.points)}</div>
      {flag && (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-caption">
          <span className={warnChipClass}>{flag.label}</span>
          <span className="sr-only">{`: ${flag.reason}.`}</span>{" "}
          <Link to={movesHref(here, row.slot)} className={compactLinkClass}>
            Find a {row.slot} <span className="sr-only">for week {row.week}</span>
          </Link>
        </div>
      )}
    </>
  );
}

type GridProps = {
  grid: LineupGrid;
  here: PageUrl;
  /** The playoff week my team sits out on a bye: no lineup to set, so its cells stay empty. */
  byeWeek?: number | null;
};

/** My auto-lineup for each remaining week, one column per week and one row per slot. */
export function WeeksAheadGrid({ grid, here, byeWeek = null }: GridProps) {
  if (grid.weeks.length === 0) return <p className="py-6 text-muted">Season over</p>;
  const current = grid.weeks[0];
  const byWeek = new Map(grid.weeks.map((w) => [w, grid.rows.filter((r) => r.week === w)]));
  const slots = grid.rows.filter((r) => r.week === current).map((r) => r.slot);
  return (
    <ScrollRegion label="Weeks ahead lineup" bleed>
      <table className="w-full border-collapse text-left text-body">
        <caption className="sr-only">
          Weeks ahead: your best lineup for each remaining week, through the last playoff week. Points are expected points.
        </caption>
        <thead>
          <tr>
            {/* the slot column stays pinned while the weeks scroll sideways */}
            <th
              scope="col"
              className="sticky left-0 z-raised border-r border-b border-forest border-r-track bg-page py-2 pr-2.5 text-caption"
            >
              Slot
            </th>
            {grid.weeks.map((w) => (
              <th
                key={w}
                scope="col"
                className={cn(
                  "border-r border-b border-forest border-r-track px-2.5 py-2 text-caption last:border-r-0",
                  playoffTint(grid, w),
                )}
              >
                Week {w}
                {w === current && (
                  <>
                    {" "}
                    <span className="sr-only">this week</span>
                  </>
                )}
                {grid.playoff_weeks.includes(w) && (
                  <span className="block text-caption font-semibold text-forest">{w === byeWeek ? "bye this round" : "playoffs"}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {slots.map((slot, i) => (
            <tr key={`${slot}-${i}`}>
              <th
                scope="row"
                className="sticky left-0 z-raised border-r border-b border-track bg-page py-2 pr-2.5 text-note font-semibold whitespace-nowrap"
              >
                {slot}
              </th>
              {grid.weeks.map((w) => {
                const row = byWeek.get(w)?.[i];
                return (
                  <td key={w} className={cn(CELL, playoffTint(grid, w))}>
                    {row && w !== byeWeek ? <Cell row={row} here={here} /> : "–"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollRegion>
  );
}
