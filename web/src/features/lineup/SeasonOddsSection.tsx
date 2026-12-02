import type { ReactNode } from "react";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import { StatStrip } from "@/components/StatStrip";
import { PlayoffSince } from "@/features/thisweek/digest/Results";
import { myOdds, oddsStats } from "@/features/thisweek/leagues/logic";
import { useLeagueApi, useLeagueRow } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";

/** "Season odds": make playoffs with its change since last week, first-round bye, win the title, expected wins with the record. */
export function SeasonOddsSection() {
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const digest = useLeagueApi("/api/leagues/{league}/digest");
  const { viewed } = useTeam();
  const league = useLeagueRow();
  const record = (viewed ?? league)?.record;
  const change = digest.kind === "ready" ? (digest.data.odds_change.find((r) => r.is_me) ?? null) : null;
  const subs: Record<string, ReactNode> = {
    "Make playoffs": change && <PlayoffSince row={change} />,
    "Expected wins": record && `${record} so far`,
  };
  return (
    <Section title="Season odds" caption="Odds assume current rosters.">
      <ApiBoundary state={odds}>
        {(rows) => <StatStrip items={oddsStats(myOdds(rows)).map((s) => ({ ...s, sub: subs[s.label] }))} />}
      </ApiBoundary>
    </Section>
  );
}
