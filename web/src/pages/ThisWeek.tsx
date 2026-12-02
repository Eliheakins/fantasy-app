import { PageHeader } from "@/components/PageHeader";
import { DigestView } from "@/features/thisweek/digest/DigestView";
import { SinceLastLooked } from "@/features/thisweek/SinceLastLooked";
import { usePageEyebrow } from "@/lib/week";

/** Since last look: what changed since the last visit, then the selected league's digest. */
export default function ThisWeek() {
  const eyebrow = usePageEyebrow("Since last look");
  return (
    <div className="flex flex-col">
      <PageHeader title="Since you last looked" eyebrow={eyebrow} />
      <SinceLastLooked />
      <DigestView />
    </div>
  );
}
