import { lazy, type ReactNode, Suspense } from "react";
import { createBrowserRouter, Outlet, type RouteObject } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAdmin } from "@/components/layout/RequireAdmin";
import { RequireSession } from "@/components/layout/RequireSession";
import { RouteError } from "@/components/layout/RouteError";
import { useRouteAnnounce } from "@/hooks/useRouteAnnounce";
import { LegacyView, OLD_MOVES_VIEWS, redirectRoutes } from "@/lib/redirects";
import type { ExtraPath, PagePath, PublicPath } from "@/nav";
import DevViz from "@/pages/DevViz";
import Login from "@/pages/Login";
import MyLeagues from "@/pages/MyLeagues";
import NotFound from "@/pages/NotFound";
import RedeemInvite from "@/pages/RedeemInvite";

// Pages load on demand so the first paint ships only the shell. Navigation suspends inside a router transition,
// so the old page stays up (and focus lands on the new h1) once the chunk arrives; the AppShell Suspense covers first load.
const Admin = lazy(() => import("@/pages/Admin"));
const Ask = lazy(() => import("@/pages/Ask"));
const Explore = lazy(() => import("@/pages/Explore"));
const Home = lazy(() => import("@/pages/Home"));
const League = lazy(() => import("@/pages/League"));
const LeagueOdds = lazy(() => import("@/pages/LeagueOdds"));
const LeagueTables = lazy(() => import("@/pages/LeagueTables"));
const MovesOverview = lazy(() => import("@/pages/MovesOverview"));
const MyTeam = lazy(() => import("@/pages/MyTeam"));
const Player = lazy(() => import("@/pages/Player"));
const PlayersCompare = lazy(() => import("@/pages/PlayersCompare"));
const Roster = lazy(() => import("@/pages/Roster"));
const Streaming = lazy(() => import("@/pages/Streaming"));
const Scorecard = lazy(() => import("@/pages/Scorecard"));
const Scores = lazy(() => import("@/pages/Scores"));
const SinceLastLook = lazy(() => import("@/pages/SinceLastLook"));
const Trades = lazy(() => import("@/pages/Trades"));
const TeamLineup = lazy(() => import("@/pages/TeamLineup"));
const Waivers = lazy(() => import("@/pages/Waivers"));
const WeeksAhead = lazy(() => import("@/pages/WeeksAhead"));
const WelcomeDialog = lazy(() => import("@/features/leagues/WelcomeDialog").then((m) => ({ default: m.WelcomeDialog })));

// Each map is keyed by nav.ts paths, so tsc fails when a page is missing here or a path is not in nav.ts.
/** Every tab page. Add a page here and in nav.ts. Several still mount today's page until their own page lands. */
const PAGES: Record<PagePath, ReactNode> = {
  "/": <Home />,
  "/scores": <Scores />,
  "/team": <MyTeam />,
  "/team/lineup": <TeamLineup />,
  "/team/weeks": <WeeksAhead />,
  "/team/roster": <Roster />,
  "/team/since": <SinceLastLook />,
  "/moves": (
    <LegacyView views={OLD_MOVES_VIEWS}>
      <MovesOverview />
    </LegacyView>
  ),
  "/moves/waivers": <Waivers />,
  "/moves/streaming": <Streaming />,
  "/moves/trades": <Trades />,
  "/league": <League />,
  "/league/odds": <LeagueOdds />,
  "/league/tables": <LeagueTables />,
  "/players/find": <Explore />,
  "/players/compare": <PlayersCompare />,
};

/** The other pages in the shell (`EXTRA_TITLES`); /admin also sits behind `RequireAdmin`, below. */
const EXTRAS: Record<Exclude<ExtraPath, "/admin">, ReactNode> = {
  "/ask": <Ask />,
  "/my-leagues": <MyLeagues />,
  "/model": <Scorecard />,
  "/players/:gsisId": <Player />,
};

/** The pages a signed-out visitor can reach (`PUBLIC_TITLES`). */
const PUBLIC: Record<PublicPath, ReactNode> = {
  "/login": <Login />,
  "/invite/:token": <RedeemInvite />,
};

/** The public pages' frame: the same title owner as the shell's, with no team to name. */
function PublicFrame() {
  useRouteAnnounce(null);
  return <Outlet />;
}

export const routes: RouteObject[] = [
  { element: <PublicFrame />, children: Object.entries(PUBLIC).map(([path, element]) => ({ path, element })) },
  {
    element: <RequireSession />,
    children: [
      {
        element: (
          <>
            <AppShell />
            <Suspense fallback={null}>
              <WelcomeDialog />
            </Suspense>
          </>
        ),
        // a page chunk that 404s after a redeploy lands here instead of React Router's default screen
        errorElement: <RouteError />,
        children: [
          ...Object.entries({ ...PAGES, ...EXTRAS }).map(([path, element]) => ({ path, element })),
          { element: <RequireAdmin />, children: [{ path: "/admin" satisfies ExtraPath, element: <Admin /> }] },
          ...redirectRoutes,
          ...(import.meta.env.DEV ? [{ path: "/dev/viz", element: <DevViz /> }] : []),
          { path: "*", element: <NotFound /> },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
