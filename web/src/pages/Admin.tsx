import { DataWarnings } from "@/features/admin/DataWarnings";
import { People } from "@/features/admin/People";
import { RefreshPanel } from "@/features/admin/RefreshPanel";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";

/** For the admin only (the server refuses everyone else): the data warnings, who can sign in, and the data refresh. */
export default function Admin() {
  return (
    <section className="px-(--page-pad) py-6">
      {/* a page part, so the first section below keeps its rule (.page-part ~ .page-part in index.css) */}
      <PageHeader ruled title="Admin" subtitle="Data warnings, people who can sign in, and the data refresh." />
      <Section id="warnings" title="Data warnings" caption="What is stale, missing or failed in the data.">
        <DataWarnings />
      </Section>
      <Section title="People" caption="Send each person their link yourself. Nothing is emailed.">
        <People />
      </Section>
      <Section title="Refresh">
        <RefreshPanel />
      </Section>
    </section>
  );
}
