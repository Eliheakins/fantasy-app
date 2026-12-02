import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { useNavTo } from "@/components/nav/links";
import { Button } from "@/components/ui/button";
import { rowRuleClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { EXTRA_TITLES, NAV_TABS, pagePath, tabOf } from "@/nav";
import { Sheet } from "./Sheet";

const PILL = "inline-flex min-h-[44px] items-center rounded-full border px-3 text-note leading-(--lh-body)";

/** The phone bar's tab name; it opens "Go to", every page grouped by tab, and choosing one opens it and closes the list. */
export function PageList() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const to = useNavTo();
  const here = pagePath(pathname);
  const label = tabOf(pathname)?.label ?? (EXTRA_TITLES as Readonly<Record<string, string>>)[here] ?? "Menu";
  const trigger = (
    <Button variant="bare" className="min-h-[44px] min-w-0 flex-1 justify-start gap-1 rounded-md px-1 text-heading font-semibold">
      <span className="truncate">{label}</span> <span className="sr-only">pages</span>
      <ChevronDown aria-hidden size={18} className="flex-none" />
    </Button>
  );
  return (
    <Sheet title="Go to" trigger={trigger} open={open} onOpenChange={setOpen}>
      <div>
        {NAV_TABS.map(({ label: tab, icon: Icon, subs }) => (
          <div key={tab} className={cn(rowRuleClass, "py-2")}>
            <p aria-hidden className="flex items-center gap-2 font-semibold">
              <Icon aria-hidden size={18} />
              {tab}
            </p>
            <ul aria-label={tab} className="mt-1 ml-[26px] flex flex-wrap gap-1.5">
              {subs.map((sub) => {
                const current = sub.path === here;
                return (
                  <li key={sub.path}>
                    <Link
                      to={to(sub.path)}
                      onClick={() => setOpen(false)}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        PILL,
                        current ? "border-forest bg-forest font-semibold text-white" : "border-panel-line bg-surface text-ink",
                      )}
                    >
                      {sub.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
