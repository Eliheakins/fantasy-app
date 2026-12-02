import { ApiBoundary } from "@/components/ApiBoundary";
import type { PageUrl } from "@/components/nav/links";
import { Section } from "@/components/Section";
import { useLeagueApi } from "@/lib/league";
import { WeeksAheadGrid } from "./WeeksAheadGrid";

/** The best lineup for each remaining week. Asks for the grid only, so it starts no simulation. */
export function WeeksAheadSection({ here }: { here: PageUrl }) {
  const grid = useLeagueApi("/api/leagues/{league}/lineup-grid");
  return (
    <Section
      title="Weeks ahead"
      caption="Your best lineup each remaining week, through the last playoff week, in expected points. Bye and Weak mark a slot worth filling."
    >
      <ApiBoundary state={grid}>{(g) => <WeeksAheadGrid grid={g} here={here} />}</ApiBoundary>
    </Section>
  );
}
