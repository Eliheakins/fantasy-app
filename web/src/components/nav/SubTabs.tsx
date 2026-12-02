import { Link, useLocation } from "react-router";
import { useNavTo } from "@/components/layout/navLinks";
import { cn } from "@/lib/utils";
import { pagePath, tabOf } from "@/nav";

type Variant = "band" | "page";

const LINK: Record<Variant, { base: string; on: string; off: string }> = {
  // chips on the header's tab row, which scroll sideways when the row is narrow (768 px); `after:` grows the 28 px
  // chip's hit area to 44 px, inside the 48 px row so the scroller does not clip it
  band: {
    base: "relative inline-flex items-center rounded-full px-2.5 py-1 text-[13px] leading-5 after:absolute after:inset-x-0 after:-inset-y-[8px]",
    on: "bg-chrome-accent font-semibold text-forest",
    off: "text-chrome-text hover:text-white",
  },
  // an underlined row at the top of a phone page; the ring sits inside so the scroller does not clip it
  page: {
    base: "-mb-px flex min-h-[44px] items-center whitespace-nowrap border-b-[3px] text-body focus-visible:-outline-offset-2",
    on: "border-forest font-semibold text-ink",
    off: "border-transparent text-muted hover:text-ink",
  },
};

type Props = { variant: Variant; className?: string };

/** The open tab's pages, the current one marked: chips after a divider on the header band, or an underlined row that
 * scrolls sideways at the top of a phone page. Nothing outside the tabs. */
export function SubTabs({ variant, className }: Props) {
  const { pathname } = useLocation();
  const to = useNavTo();
  const tab = tabOf(pathname);
  if (!tab) return null;
  const here = pagePath(pathname);
  const look = LINK[variant];
  const band = variant === "band";
  return (
    <nav
      aria-label={`${tab.label} pages`}
      className={cn(
        band
          ? "flex items-center gap-5 relative overflow-x-auto pr-1 [scrollbar-width:none]"
          : "relative overflow-x-auto border-b border-rule [scrollbar-width:none]",
        className,
      )}
    >
      {band && <span aria-hidden className="h-6 w-px flex-none bg-chrome-line" />}
      <ul className={band ? "flex flex-none items-center gap-1.5" : "flex gap-[22px] px-[var(--page-pad)]"}>
        {tab.subs.map((sub) => {
          const current = sub.path === here;
          return (
            <li key={sub.path} className="flex-none">
              <Link to={to(sub.path)} aria-current={current ? "page" : undefined} className={cn(look.base, current ? look.on : look.off)}>
                {sub.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
