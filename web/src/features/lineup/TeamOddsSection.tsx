import type { ReactNode } from "react";
import { readyOr } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import { StatStrip } from "@/components/StatStrip";
import { doneMessage, phaseOf, usePhaseRow } from "@/features/effects/phase";
import { OddsSince } from "@/features/thisweek/digest/Results";
import { useLeagueApi, useLeagueRow } from "@/lib/league";
import { type OddsKey, mine, oddsStats } from "@/lib/odds";
import { useTeam } from "@/lib/teamContext";

/** "Season odds" for the viewed team: make playoffs with its change since last week, first-round bye, win the title,
 * expected wins with the record. In the playoffs the title chance with its change; once out or over, a line. */
export function TeamOddsSection() {
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const digest = useLeagueApi("/api/leagues/{league}/digest");
  const { viewed } = useTeam();
  const league = useLeagueRow();
  const record = (viewed ?? league)?.record;
  const change = mine(readyOr(digest)?.odds_change ?? []);
  const phaseRow = usePhaseRow();
  const phase = phaseOf(phaseRow);
  const done = doneMessage(phase, phaseRow?.playoff_label);
  const subs: Partial<Record<OddsKey, ReactNode>> = {
    playoffs: change && <OddsSince row={change} of="playoffs" />,
    title: phase !== "season" && change && <OddsSince row={change} of="title" />,
    wins: record && `${record} so far`,
  };
  return (
    <Section title="Season odds" caption="Odds assume current rosters.">
      {done ? (
        <p className="text-body">{done}</p>
      ) : (
        <ApiBoundary state={odds}>
          {(rows) => <StatStrip items={oddsStats(mine(rows), phase !== "season").map((s) => ({ ...s, sub: subs[s.key] }))} />}
        </ApiBoundary>
      )}
    </Section>
  );
}
