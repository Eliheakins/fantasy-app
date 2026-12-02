import { House, Repeat, TrendingUp, User, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type SubPage = { path: string; label: string };
type Tab = { label: string; icon: LucideIcon; subs: readonly [SubPage, ...SubPage[]] };

/** The five tabs, in display order, each with its pages (sub-tabs); a tab opens on its first. From md up the header's
 * second row shows them with the open tab's pages as chips; on phones the tab name opens a list of every page. Add a
 * page here and in routes.tsx. */
export const NAV_TABS = [
  {
    label: "Home",
    icon: House,
    subs: [
      { path: "/", label: "Overview" },
      { path: "/scores", label: "Scores" },
    ],
  },
  {
    label: "My team",
    icon: User,
    subs: [
      { path: "/team", label: "Overview" },
      { path: "/team/lineup", label: "Lineup" },
      { path: "/team/weeks", label: "Weeks ahead" },
      { path: "/team/roster", label: "Roster" },
      { path: "/team/since", label: "Since last look" },
    ],
  },
  {
    label: "Adds & trades",
    icon: Repeat,
    subs: [
      { path: "/moves", label: "Overview" },
      { path: "/moves/waivers", label: "Waivers" },
      { path: "/moves/streaming", label: "Streaming" },
      { path: "/moves/trades", label: "Trades" },
    ],
  },
  {
    label: "League",
    icon: TrendingUp,
    subs: [
      { path: "/league", label: "Overview" },
      { path: "/league/odds", label: "Odds" },
      { path: "/league/tables", label: "Tables" },
    ],
  },
  {
    label: "Players",
    icon: Users,
    subs: [
      { path: "/players/find", label: "Find players" },
      { path: "/players/compare", label: "Compare" },
    ],
  },
] as const satisfies readonly Tab[];

export type NavTab = (typeof NAV_TABS)[number];
/** Every page under a tab. */
export type PagePath = NavTab["subs"][number]["path"];

/** An Overview is named by its tab ("League"), any other page by its label and tab ("Waivers · Adds & trades"). */
const titleOf = (tab: Tab, sub: SubPage): string => (sub.label === "Overview" ? tab.label : `${sub.label} · ${tab.label}`);

/** The document title of each tab page. */
export const PAGE_TITLES = Object.fromEntries(
  NAV_TABS.flatMap((tab: Tab) => tab.subs.map((sub) => [sub.path, titleOf(tab, sub)])),
) as Readonly<Record<PagePath, string>>;

/** The first path segment ("/team" for "/team/lineup", "/" for "/"): every page of a tab shares it with no other tab. */
const sectionOf = (path: string): string => `/${path.split("/")[1] ?? ""}`;

/** The tab a path belongs to, deeper paths included (`/players/:gsisId` is Players); undefined for pages outside the tabs. */
export function tabOf(pathname: string): NavTab | undefined {
  const section = sectionOf(pathname);
  return NAV_TABS.find((tab: Tab) => tab.subs.some((sub) => sectionOf(sub.path) === section));
}

/** A pathname without a trailing slash ("/team/lineup/" is "/team/lineup"), to compare with a page's path. */
export const pagePath = (pathname: string): string => (pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);

/** True on the Home tab's pages, which cover both leagues. */
export const isHome = (pathname: string): boolean => tabOf(pathname) === NAV_TABS[0];

/** Routes in the shell that are not tabs: reached from the top bar Ask box, the footer, and Players. routes.tsx mounts
 * a page at each key. The player page's title stands until it names the player (`usePageName`). */
export const EXTRA_TITLES = {
  "/admin": "Admin",
  "/ask": "Ask",
  "/my-leagues": "My leagues",
  "/model": "Model scorecard",
  "/players/:gsisId": "Player",
} as const satisfies Readonly<Record<string, string>>;

export type ExtraPath = keyof typeof EXTRA_TITLES;

/** The pages a signed-out visitor can reach, outside the shell: sign in, and the page an invite link opens. */
export const PUBLIC_TITLES = {
  "/login": "Sign in",
  "/invite/:token": "Choose a password",
} as const satisfies Readonly<Record<string, string>>;

export type PublicPath = keyof typeof PUBLIC_TITLES;

/** The pages whose data follows the global ?week=; the week select is disabled elsewhere. */
export const WEEK_PATHS: readonly string[] = [
  "/team",
  "/team/lineup",
  "/league",
  "/league/odds",
  "/league/tables",
] satisfies readonly PagePath[];
