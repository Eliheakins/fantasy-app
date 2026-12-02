import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { AddLeague } from "@/features/leagues/AddLeague";
import { MyLeagueList } from "@/features/leagues/MyLeagueList";

/** Where a signed-in person adds their own Sleeper leagues and sees how each is doing. */
export default function MyLeagues() {
  return (
    <section className="px-[var(--page-pad)] py-6">
      {/* a page part, so the first section below keeps its rule (.page-part ~ .page-part in index.css) */}
      <div className="page-part">
        <PageHeader title="My leagues" subtitle="Add your Sleeper leagues to get the same projections and advice." />
      </div>
      <Section title="Your leagues" caption="You can add up to 2. A new league is read at the next refresh.">
        <MyLeagueList />
      </Section>
      <Section title="Add a league">
        <AddLeague />
      </Section>
    </section>
  );
}
