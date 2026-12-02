import { screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { AppShell } from "./AppShell";
import { PageHeader } from "@/components/PageHeader";
import { rememberExplore } from "@/stat/react/routeMemory";
import { NAV_TABS } from "@/nav";
import { errorReply, okReply, type Reply, stubApi } from "@/test/fakeApi";
import { renderWithProviders } from "@/test/render";

const FIVE = ["Home", "My team", "Adds & trades", "League", "Players"];

beforeEach(() => {
  const status = {
    freshness: [],
    missing_layers: [],
    simulation_behind_inputs: null,
    refresh_runs: [],
    live_refresh: { enabled: false, active: false, last_ok_at: null },
  };
  const shell: Record<string, Reply> = {
    "/api/status": okReply(status),
    "/api/leagues": okReply([]),
    "/api/auth/me": okReply({ email: "me@example.com", is_admin: false, sleeper_user_id: null }),
    "/api/stat/health": errorReply("no_data", "No stat data", 404), // the banner then reads no stat health
  };
  stubApi(({ url }) => shell[url]);
  window.localStorage.clear();
  rememberExplore("");
});

function renderAt(entry: string) {
  renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route path="*" element={<PageHeader title="page" />} />
      </Route>
    </Routes>,
    { route: entry, league: true },
  );
}

const desktop = () => within(screen.getByRole("navigation", { name: "Main" }));
const tabs = () => within(screen.getByRole("navigation", { name: "Main tabs" }));
const search = (link: HTMLElement) => new URL(link.getAttribute("href") ?? "", "http://x").searchParams;

describe("tabs", () => {
  it("are the five pages in order, on the top row and the phone bottom bar", () => {
    renderAt("/");

    expect(NAV_TABS.map((t) => t.label)).toEqual(FIVE);
    expect(
      desktop()
        .getAllByRole("link")
        .map((l) => l.textContent?.trim()),
    ).toEqual(FIVE);
    expect(
      tabs()
        .getAllByRole("link")
        .map((l) => l.textContent?.trim()),
    ).toEqual(FIVE);
  });

  it("have no More button or sheet", () => {
    renderAt("/");

    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  });

  it.each([
    ["/moves/trades", "Adds & trades"],
    ["/moves", "Adds & trades"],
    ["/team/since", "My team"],
    ["/scores", "Home"],
    ["/players/00-0033873", "Players"],
  ])("mark the tab that holds %s", (path, label) => {
    renderAt(path);

    expect(desktop().getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    expect(tabs().getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    const others = [...desktop().getAllByRole("link"), ...tabs().getAllByRole("link")].filter((l) => l.textContent?.trim() !== label);
    for (const link of others) expect(link).not.toHaveAttribute("aria-current");
  });

  it("mark no tab on a page outside them", () => {
    renderAt("/ask");

    expect(screen.getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page")).toEqual([]);
  });

  it("open each tab on its first page", () => {
    renderAt("/ask");

    const paths = desktop()
      .getAllByRole("link")
      .map((l) => l.getAttribute("href"));
    expect(paths).toEqual(["/", "/team", "/moves", "/league", "/players/find"]);
  });
});

describe("nav links", () => {
  it("carry only league, team and week from a page with other params", () => {
    renderAt("/moves/trades?league=a&team=2&week=6&rank=playoffs&p=x&q=y");

    const links = [...desktop().getAllByRole("link"), ...tabs().getAllByRole("link")];
    expect(links).toHaveLength(10);
    for (const link of links) {
      expect([...search(link).keys()].sort()).toEqual(["league", "team", "week"]);
      expect(search(link).get("week")).toBe("6");
      expect(search(link).get("team")).toBe("2");
    }
  });

  it("carry nothing when the URL has no shared params", () => {
    renderAt("/league");

    expect(desktop().getByRole("link", { name: "My team" })).toHaveAttribute("href", "/team");
  });

  it("keep only league, team and week from an Explore URL, except Players, which keeps the Explore query", () => {
    renderAt("/players/find?league=a&team=2&week=3&p=00-0033873&s=rec_yards");

    expect(desktop().getByRole("link", { name: "League" })).toHaveAttribute("href", "/league?league=a&team=2&week=3");
    expect(search(desktop().getByRole("link", { name: "Players" })).get("s")).toBe("rec_yards");
  });
});

describe("footer", () => {
  it("links to the model scorecard keeping league, team and week", () => {
    renderAt("/team/lineup?league=a&team=2&week=6&view=x");

    const link = screen.getByRole("link", { name: "Model scorecard" });
    expect(new URL(link.getAttribute("href") ?? "", "http://x").pathname).toBe("/model");
    expect([...search(link).keys()].sort()).toEqual(["league", "team", "week"]);
    expect(screen.getByText(/Data from Sleeper and nflverse/)).toBeInTheDocument();
  });
});
