import type { ReactNode } from "react";
import { Navigate, type RouteObject, useLocation } from "react-router";
import type { ExtraPath, PagePath } from "@/nav";

type Target = PagePath | ExtraPath;

/** Sends an old path to its new home, keeping every query param (league, team, week, Explore's own) and the hash, except
 * `drop`, the param the old path used to pick what the new path now is. */
function KeepQuery({ to, drop }: { to: Target; drop?: string }) {
  const { search: current, hash } = useLocation();
  const params = new URLSearchParams(current);
  if (drop) params.delete(drop);
  const search = params.toString();
  return <Navigate to={{ pathname: to, search: search ? `?${search}` : "", hash }} replace />;
}

/** On a path whose old `?view=` picked part of the page: a known view goes to the page that has that part now (dropping
 * `view`); any other view, or none, shows `children`. */
export function LegacyView({ views, children }: { views: Readonly<Record<string, Target>>; children: ReactNode }) {
  const view = new URLSearchParams(useLocation().search).get("view");
  return view !== null && Object.hasOwn(views, view) ? <KeepQuery to={views[view]!} drop="view" /> : children;
}

/** The old Moves filters (`/moves?view=fa|trades`), now Adds & trades pages; routes.tsx wraps the `/moves` page in it. */
export const OLD_MOVES_VIEWS = { fa: "/moves/waivers", trades: "/moves/trades" } as const satisfies Record<string, PagePath>;

const to = (path: Target) => <KeepQuery to={path} />;

/** Routes for the paths of the earlier layouts, so bookmarks and shared links keep working. */
export const redirectRoutes: RouteObject[] = [
  { path: "/lineup", element: <LegacyView views={{ ahead: "/team/weeks" }}>{to("/team/lineup")}</LegacyView> },
  { path: "/season", element: to("/league") },
  { path: "/players", element: to("/team/roster") }, // the old /players page was the roster table
  { path: "/waivers", element: to("/moves/waivers") },
  { path: "/trades", element: to("/moves/trades") },
  { path: "/outlook", element: to("/league/odds") },
  { path: "/scoreboard", element: to("/scores") },
  { path: "/digest", element: to("/team/since") },
  { path: "/scorecard", element: to("/model") },
  { path: "/explore", element: to("/players/find") },
];
