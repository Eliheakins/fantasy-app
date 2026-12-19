import { ApiBoundary } from "@/components/ApiBoundary";
import type { PageUrl } from "@/components/nav/links";
import { Section } from "@/components/Section";
import { doneMessage, phaseOf, usePhaseRow } from "@/features/effects/phase";
import { useLeagueApi } from "@/lib/league";
import { WeeksAheadGrid } from "./WeeksAheadGrid";

/** The best lineup for each remaining week. Asks for the grid only, so it starts no simulation. A playoff bye marks its
 * week; once out or over, a line instead. */
export function WeeksAheadSection({ here }: { here: PageUrl }) {
  const grid = useLeagueApi("/api/leagues/{league}/lineup-grid");
  const row = usePhaseRow();
  const done = doneMessage(phaseOf(row), row?.playoff_label);
  const byeWeek = row?.team_phase === "bye" ? (row.current_week ?? null) : null;
  return (
    <Section
      title="Weeks ahead"
      caption="Your best lineup each remaining week, through the last playoff week, in expected points. Bye and Weak mark a slot worth filling."
    >
      {done ? (
        <p className="text-body">{done}</p>
      ) : (
        <ApiBoundary state={grid}>{(g) => <WeeksAheadGrid grid={g} here={here} byeWeek={byeWeek} />}</ApiBoundary>
      )}
    </Section>
  );
}
