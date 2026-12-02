import { Suspense, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { Loading } from "@/components/ApiBoundary";
import { Footer } from "./Footer";
import { NoLeaguesNotice } from "./NoLeaguesNotice";
import { PhoneBar } from "./PhoneBar";
import { TeamBanner } from "./TeamBanner";
import { TopBar } from "./TopBar";
import { SubTabs } from "@/components/nav/SubTabs";
import { TabRow } from "@/components/nav/TabRow";
import { PageNameContext, useRouteAnnounce } from "@/hooks/useRouteAnnounce";
import { TeamProvider } from "@/lib/TeamProvider";
import { useTeam } from "@/lib/teamContext";
import { isHome } from "@/nav";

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
  const { viewed } = useTeam();
  const { pathname } = useLocation();
  // Home covers both leagues, so a team left in the URL is not the one shown
  const shown = isHome(pathname) ? null : viewed;
  const setPageName = useRouteAnnounce(shown ? (shown.team_name ?? `Team ${shown.roster_id}`) : null);
  const scrolled = useScrolled();
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-skip-link focus:rounded focus:bg-focus focus:px-4 focus:py-3 focus:text-white"
      >
        Skip to content
      </a>
      <header
        data-scrolled={scrolled || undefined}
        className="on-chrome sticky top-0 z-header bg-forest text-white shadow-chrome transition-shadow data-[scrolled]:shadow-chrome-scrolled"
      >
        <PhoneBar />
        <div className="hidden md:block">
          <TopBar />
          <TabRow />
        </div>
      </header>
      <div className="flex min-w-0 flex-1 flex-col">
        <NoLeaguesNotice />
        <TeamBanner />
        <SubTabs variant="page" className="md:hidden" />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-page flex-1 outline-none">
          <Suspense fallback={<Loading />}>
            <PageNameContext value={setPageName}>
              <Outlet />
            </PageNameContext>
          </Suspense>
        </main>
        <Footer />
      </div>
    </div>
  );
}

/** The sticky Forest header: from 768 px up an 88 px band (top row, then tabs and the open tab's pages); below that a
 * 52 px bar whose tab name and league chip open sheets, with the open tab's pages at the top of the page. */
export function AppShell() {
  return (
    <TeamProvider>
      <Frame />
    </TeamProvider>
  );
}
