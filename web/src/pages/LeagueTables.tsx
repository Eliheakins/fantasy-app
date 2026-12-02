import { PageHeader } from "@/components/PageHeader";
import { LeagueTables } from "@/features/season/league/LeagueTables";
import { leagueTableOf } from "@/features/season/league/logic";
import { useEnumParam } from "@/lib/useSearchParam";

/** League › Tables: six league tables behind one segmented control; the table shown is `?table=` (power rankings when
 * absent). */
export default function LeagueTablesPage() {
  const [table, setTable] = useEnumParam("table", leagueTableOf, "power");
  return (
    <div>
      <PageHeader visuallyHidden title="League tables" />
      <LeagueTables table={table} onTable={setTable} />
    </div>
  );
}
