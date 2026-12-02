import { ApiBoundary } from "@/components/ApiBoundary";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { WeeksAheadGrid } from "@/features/lineup/WeeksAheadGrid";
import { useLeague, useLeagueApi } from "@/lib/league";

/** My team › Weeks ahead: the best lineup for each remaining week. Asks for the grid only, so it starts no simulation. */
export default function WeeksAhead() {
  const { league } = useLeague();
  const grid = useLeagueApi("/api/leagues/{league}/lineup-grid");
  return (
    <div>
      <PageHeader title="Weeks ahead" visuallyHidden />
      {/* the first section opens the page: no rule above it */}
      <div>
        <Section
          title="Weeks ahead"
          caption="Your best lineup each remaining week, through the last playoff week, in expected points. Bye and Weak mark a slot worth filling."
        >
          <ApiBoundary state={grid}>{(g) => <WeeksAheadGrid grid={g} league={league ?? ""} />}</ApiBoundary>
        </Section>
      </div>
    </div>
  );
}
