import { type To, useLocation } from "react-router";
import { copyShared } from "@/lib/sharedParams";
import { isHome } from "@/nav";
import { lastExploreParams } from "@/stat/react/routeMemory";

/** Where the page is. A page passes its `useLocation()` to the features under it, which build their links from it
 * (navSearch) instead of reading the URL themselves. */
export type PageUrl = { pathname: string; search: string };

/**
 * The `search` for a nav link to `path`: league, team and week from the current URL (no team for Home, which covers
 * both leagues), plus the last Explore query for /players/find (the current one while already there, since the
 * memory is written after render).
 */
export function navSearch(path: string, currentSearch: string, currentPathname: string): string {
  const next =
    path !== "/players/find" ? new URLSearchParams() : currentPathname === path ? new URLSearchParams(currentSearch) : lastExploreParams();
  copyShared(new URLSearchParams(currentSearch), next);
  if (isHome(path)) next.delete("team");
  const text = next.toString();
  return text ? `?${text}` : "";
}

/** A link target builder for the current URL: `to(path)` keeps only league, team and week (navSearch). */
export function useNavTo(): (path: string) => To {
  const { pathname, search } = useLocation();
  return (path) => ({ pathname: path, search: navSearch(path, search, pathname) });
}
