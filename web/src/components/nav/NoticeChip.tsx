import { warnChipClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { useHeaderWarnings, WarningsLink } from "./notices";

/** "2 warnings" as an amber chip on the header band, linking to the Admin page's list; only for whoever can act on
 * them, and nothing when the data is fine. */
export function NoticeChip() {
  const count = useHeaderWarnings();
  return (
    <div aria-live="polite" role="status">
      {count > 0 && (
        <WarningsLink count={count} className={cn(warnChipClass, "inline-flex min-h-8 items-center px-3 font-semibold hover:underline")} />
      )}
    </div>
  );
}
