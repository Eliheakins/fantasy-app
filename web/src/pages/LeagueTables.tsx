import { PageHeader } from "@/components/PageHeader";
import { LeagueTables } from "@/features/season/league/LeagueTables";
import { leagueTableOf } from "@/features/season/league/logic";
import { useSearchParam } from "@/lib/useSearchParam";

/** League › Tables: six league tables behind one segmented control; the table shown is `?table=` (power rankings when
 * absent). */
export default function LeagueTablesPage() {
  const [raw, setTable] = useSearchParam("table");
  return (
    <div>
      <PageHeader visuallyHidden title="League tables" />
      <div>
        <LeagueTables table={leagueTableOf(raw)} onTable={(next) => setTable(next === "power" ? null : next)} />
      </div>
    </div>
  );
}
