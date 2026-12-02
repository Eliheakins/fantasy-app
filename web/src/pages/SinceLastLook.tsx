import { PageHeader } from "@/components/PageHeader";
import { DigestView } from "@/features/thisweek/digest/DigestView";
import { useLeagueRow } from "@/lib/league";

/** My team › Since last look: the selected league's week in numbers, what changed since the last visit, and the digest. */
export default function SinceLastLook() {
  const league = useLeagueRow() ?? null;
  return (
    <div>
      <PageHeader title="Since last look" visuallyHidden />
      <DigestView key={league?.league_key} league={league} />
    </div>
  );
}
