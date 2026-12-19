import type { Stat } from "@/components/StatStrip";
import type { SeasonOddsRow } from "@/lib/outlookTypes";
import { formatNumber, formatPercent } from "@/viz";

// The season-odds rules every page shares: Home, My team, League and Since last look.

const DECIMAL_BELOW = 0.1;

/** One rule for every season odd: whole percents, one decimal under 10% so small odds do not read as 0. */
export function oddsPercent(fraction: number | null | undefined): string {
  if (fraction == null) return "–";
  return fraction < DECIMAL_BELOW ? `${(fraction * 100).toFixed(1)}%` : formatPercent(fraction);
}

/** The viewed team's row (`is_me`), or null when the rows have none. */
export function mine<T extends { is_me: boolean }>(rows: readonly T[]): T | null {
  return rows.find((r) => r.is_me) ?? null;
}

/** What a block says when the saved odds hold no row for the viewed team. */
export const NO_ODDS_ROW = "The saved odds have no row for your team.";

export type OddsKey = "playoffs" | "bye" | "title" | "wins";

/** The four season odds every summary shows, in order; dashes when my row is missing. In the playoffs only the title is
 * still open, so it is the one stat. */
export function oddsStats(row: SeasonOddsRow | null, playoffs = false): (Stat & { key: OddsKey })[] {
  const all: (Stat & { key: OddsKey })[] = [
    { key: "playoffs", label: "Make playoffs", value: oddsPercent(row?.p_playoffs) },
    { key: "bye", label: "First-round bye", value: oddsPercent(row?.p_bye) },
    { key: "title", label: "Win the title", value: oddsPercent(row?.p_title) },
    { key: "wins", label: "Expected wins", value: row?.exp_wins == null ? "–" : formatNumber(row.exp_wins) },
  ];
  return playoffs ? all.filter((s) => s.key === "title") : all;
}
