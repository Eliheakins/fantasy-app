import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { Loading } from "@/components/ApiBoundary";
import { Footer } from "./Footer";
import { navSearch } from "./navLinks";
import { NoLeaguesNotice } from "./NoLeaguesNotice";
import { StatusBanner } from "./StatusBanner";
import { TeamBanner } from "./TeamBanner";
import { TopBar } from "./TopBar";
import { PageNameContext, useRouteAnnounce } from "@/hooks/useRouteAnnounce";
import { TeamProvider } from "@/lib/TeamProvider";
import { useTeam } from "@/lib/teamContext";
import { NAV_TABS, tabOf } from "@/nav";
import { cn } from "@/lib/utils";

/** True once the page has scrolled, so the sticky header's shadow deepens over the content. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return scrolled;
}

function Frame() {
  const { search, pathname } = useLocation(); // nav links keep only ?league=, ?team= and ?week=
  const { viewed } = useTeam();
  const setPageName = useRouteAnnounce(viewed ? (viewed.team_name ?? `Team ${viewed.roster_id}`) : null);
  const scrolled = useScrolled();
  const current = tabOf(pathname);
  // each tab opens on its first page and is current on any page under it
  const tabLinks = NAV_TABS.map((tab) => {
    const path = tab.subs[0].path;
    return { tab, to: { pathname: path, search: navSearch(path, search, pathname) }, active: tab === current };
  });
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-skip-link focus:rounded focus:bg-focus focus:px-4 focus:py-3 focus:text-white"
      >
        Skip to content
      </a>
      <div
        data-scrolled={scrolled || undefined}
        className="on-chrome bg-forest text-white shadow-chrome transition-shadow md:sticky md:top-0 md:z-header data-[scrolled]:md:shadow-chrome-scrolled"
      >
        <TopBar />
        <nav aria-label="Main" className="hidden bg-chrome-tabs md:block">
          <ul className="mx-auto flex w-full max-w-page gap-8 px-[var(--page-pad)]">
            {tabLinks.map(({ tab, to, active }) => (
              <li key={tab.label}>
                <Link
                  to={to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[48px] items-center border-b-[3px] pt-[3px] text-heading",
                    active ? "border-chrome-accent font-semibold text-white" : "border-transparent text-chrome-text hover:text-white",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="tab-bar-offset flex min-w-0 flex-1 flex-col md:pb-0">
        <StatusBanner />
        <NoLeaguesNotice />
        <TeamBanner />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-page flex-1 outline-none">
          <Suspense fallback={<Loading />}>
            <PageNameContext value={setPageName}>
              <Outlet />
            </PageNameContext>
          </Suspense>
        </main>
        <Footer />
      </div>
      <nav aria-label="Main tabs" className="tab-bar on-chrome fixed inset-x-0 bottom-0 z-tab-bar flex bg-forest shadow-tab-bar md:hidden">
        {tabLinks.map(({ tab: { label, icon: Icon }, to, active }) => (
          <Link
            key={label}
            to={to}
            aria-current={active ? "page" : undefined}
            className={cn(
              "tab-link flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-body",
              active ? "font-semibold text-white" : "text-chrome-text",
            )}
          >
            <Icon size={20} aria-hidden />
            <span className="tab-label">{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Forest header band with the tab row as its second row, sticky from 768 px up; below that the tabs move to a Forest bottom bar. */
export function AppShell() {
  return (
    <TeamProvider>
      <Frame />
    </TeamProvider>
  );
}
