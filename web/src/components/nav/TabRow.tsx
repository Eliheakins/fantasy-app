import { Link, useLocation } from "react-router";
import { useNavTo } from "@/components/layout/navLinks";
import { cn } from "@/lib/utils";
import { NAV_TABS, tabOf } from "@/nav";
import { SubTabs } from "./SubTabs";

/** The header band's 48 px second row from md up: the five tabs (each opens its first page), a divider, then the open
 * tab's pages as chips. */
export function TabRow() {
  const { pathname } = useLocation();
  const to = useNavTo();
  const current = tabOf(pathname);
  return (
    <div className="bg-chrome-tabs">
      <div className="mx-auto flex h-[48px] w-full max-w-page items-stretch gap-5 px-[var(--page-pad)]">
        <nav aria-label="Main" className="flex-none">
          <ul className="flex h-full gap-[24px] lg:gap-[28px]">
            {NAV_TABS.map((tab) => (
              <li key={tab.label} className="flex">
                <Link
                  to={to(tab.subs[0].path)}
                  aria-current={tab === current ? "page" : undefined}
                  className={cn(
                    "flex items-center border-b-[3px] pt-[3px] text-[15px] whitespace-nowrap lg:text-heading",
                    tab === current
                      ? "border-chrome-accent font-semibold text-white"
                      : "border-transparent text-chrome-text hover:text-white",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <SubTabs variant="band" className="min-w-0" />
      </div>
    </div>
  );
}
