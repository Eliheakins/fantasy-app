import type { ReactNode } from "react";
import { readyOr } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import { StatStrip } from "@/components/StatStrip";
import { PlayoffSince } from "@/features/thisweek/digest/Results";
import { useLeagueApi, useLeagueRow } from "@/lib/league";
import { type OddsKey, mine, oddsStats } from "@/lib/odds";
import { useTeam } from "@/lib/teamContext";

/** "Season odds" for the viewed team: make playoffs with its change since last week, first-round bye, win the title,
 * expected wins with the record. */
export function TeamOddsSection() {
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const digest = useLeagueApi("/api/leagues/{league}/digest");
  const { viewed } = useTeam();
  const league = useLeagueRow();
  const record = (viewed ?? league)?.record;
  const change = mine(readyOr(digest)?.odds_change ?? []);
  const subs: Partial<Record<OddsKey, ReactNode>> = {
    playoffs: change && <PlayoffSince row={change} />,
    wins: record && `${record} so far`,
  };
  return (
    <Section title="Season odds" caption="Odds assume current rosters.">
      <ApiBoundary state={odds}>
        {(rows) => <StatStrip items={oddsStats(mine(rows)).map((s) => ({ ...s, sub: subs[s.key] }))} />}
      </ApiBoundary>
    </Section>
  );
}
