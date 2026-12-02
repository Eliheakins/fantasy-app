import type { components } from "@/api/schema";
import type { Stat } from "@/components/StatStrip";
import { ordinal } from "@/features/season/league/logic";
import { POSITION_ORDER } from "@/lib/positions";

export type StrengthRow = components["schemas"]["StrengthRow"];

const orderOf = (position: string): number => {
  const i = POSITION_ORDER.indexOf(position);
  return i === -1 ? POSITION_ORDER.length : i;
};

/** In the usual position order (QB, RB, WR, TE, K, DEF), then the rest as given; returns a new array. */
export const sortByPosition = (rows: readonly StrengthRow[]): StrengthRow[] =>
  [...rows].sort((a, b) => orderOf(a.position) - orderOf(b.position));

/** "3rd of 12": the position's league rank. */
export const rankText = (r: StrengthRow): string => `${ordinal(r.rank)} of ${r.teams}`;

/** One key number per position: points a week over a free agent, with the league rank under it. */
export function strengthStats(rows: readonly StrengthRow[]): Stat[] {
  return sortByPosition(rows).map((r) => ({
    label: r.position,
    value: r.vor_per_week.toFixed(1),
    sub: `pts a week over a free agent · ${rankText(r)}`,
  }));
}
