import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router";
import { AppShell } from "./AppShell";
import { PageHeader } from "@/components/PageHeader";
import { rememberExplore } from "@/stat/react/routeMemory";
import { NAV_TABS } from "@/nav";
import { errorReply, okReply, type Reply, stubApi } from "@/test/fakeApi";
import { renderWithProviders } from "@/test/render";

const FIVE = ["Home", "My team", "Adds & trades", "League", "Players"];
const STATUS = {
  freshness: [],
  missing_layers: ["odds"],
  simulation_behind_inputs: null,
  refresh_runs: [],
  live_refresh: { enabled: false, active: false, last_ok_at: null },
};
const LEAGUES = [
  { league_key: "a", name: "Colgate Fantasy Football" },
  { league_key: "b", name: "YinzBurgh" },
];

beforeEach(() => {
  const shell: Record<string, Reply> = {
    "/api/status": okReply(STATUS),
    "/api/leagues": okReply(LEAGUES),
    "/api/leagues/a/teams": okReply([{ roster_id: 1, team_name: "Mine", is_me: true }]),
    "/api/auth/me": okReply({ email: "me@example.com", is_admin: false, sleeper_user_id: null }),
    "/api/stat/health": errorReply("no_data", "No stat data", 404), // the notices then read no stat health
  };
  stubApi(({ url }) => shell[url]);
  window.localStorage.clear();
  rememberExplore("");
});

function Where() {
  const { pathname } = useLocation();
  return <p data-testid="where">{pathname}</p>;
}

function renderAt(entry: string) {
  renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route
          path="*"
          element={
            <>
              <PageHeader title="page" />
              <Where />
            </>
          }
        />
      </Route>
    </Routes>,
    { route: entry, league: true },
  );
}

const desktop = () => within(screen.getByRole("navigation", { name: "Main" }));
const search = (link: HTMLElement) => new URL(link.getAttribute("href") ?? "", "http://x").searchParams;
const bandChips = (tab: string) => within(screen.getAllByRole("navigation", { name: `${tab} pages` })[0] ?? document.body);

describe("desktop header", () => {
  it("has the five tabs in order", () => {
    renderAt("/");

    expect(NAV_TABS.map((t) => t.label)).toEqual(FIVE);
    expect(
      desktop()
        .getAllByRole("link")
        .map((l) => l.textContent?.trim()),
    ).toEqual(FIVE);
  });

  it.each([
    ["/moves/trades", "Adds & trades", "Trades"],
    ["/moves", "Adds & trades", "Overview"],
    ["/team/since", "My team", "Since last look"],
    ["/scores", "Home", "Scores"],
  ])("on %s marks the tab and its current sub-tab chip", (path, tab, sub) => {
    renderAt(path);

    expect(desktop().getByRole("link", { name: tab })).toHaveAttribute("aria-current", "page");
    expect(
      desktop()
        .getAllByRole("link")
        .filter((l) => l.hasAttribute("aria-current")),
    ).toHaveLength(1);
    const chip = bandChips(tab).getByRole("link", { name: sub });
    expect(chip).toHaveAttribute("aria-current", "page");
    expect(chip).toHaveClass("bg-chrome-accent");
  });

  it("marks the tab on a deeper page, and no tab outside them", () => {
    renderAt("/players/00-0033873");
    expect(desktop().getByRole("link", { name: "Players" })).toHaveAttribute("aria-current", "page");
  });

  it("marks nothing on a page outside the tabs", () => {
    renderAt("/ask");
    expect(screen.getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page")).toEqual([]);
  });

  it("opens each tab on its first page", () => {
    renderAt("/ask");
    expect(
      desktop()
        .getAllByRole("link")
        .map((l) => l.getAttribute("href")),
    ).toEqual(["/", "/team", "/moves", "/league", "/players/find"]);
  });

  it("shows the data notices as a chip, with no full-width notice bar", async () => {
    renderAt("/team");

    expect(await screen.findByRole("button", { name: /1 data notice/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /details/i })).toBeNull();
  });

  it("is one 88 px band at the top", () => {
    renderAt("/team");
    expect(screen.getByRole("banner")).toHaveClass("sticky", "top-0", "bg-forest");
  });
});

describe("nav links", () => {
  it("carry only league, team and week from a page with other params", () => {
    renderAt("/moves/trades?league=a&team=2&week=6&rank=playoffs&p=x&q=y");

    const links = [...desktop().getAllByRole("link"), ...bandChips("Adds & trades").getAllByRole("link")];
    expect(links).toHaveLength(9);
    for (const link of links) {
      expect([...search(link).keys()].sort()).toEqual(["league", "team", "week"]);
      expect(search(link).get("week")).toBe("6");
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

describe("phone header", () => {
  it("has no bottom tab bar and no More button", () => {
    renderAt("/");

    expect(screen.queryByRole("navigation", { name: "Main tabs" })).toBeNull();
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  });

  it("puts the open tab's sub-tabs at the top of the page, below md only", () => {
    renderAt("/team/lineup");

    const [band, page] = screen.getAllByRole("navigation", { name: "My team pages" });
    expect(band?.closest("header")).not.toBeNull();
    expect(page?.closest("header")).toBeNull();
    expect(page).toHaveClass("md:hidden");
    expect(within(page ?? document.body).getByRole("link", { name: "Lineup" })).toHaveAttribute("aria-current", "page");
  });

  it("opens the list of all 16 pages from the tab name, and choosing one navigates and closes it", async () => {
    renderAt("/team/lineup");

    const opener = screen.getByRole("button", { name: "My team" });
    await userEvent.click(opener);
    const sheet = within(await screen.findByRole("dialog", { name: "Go to" }));
    expect(sheet.getAllByRole("link")).toHaveLength(16);
    expect(sheet.getByRole("list", { name: "My team" })).toBeInTheDocument();
    expect(within(sheet.getByRole("list", { name: "My team" })).getByRole("link", { name: "Lineup" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await userEvent.click(within(sheet.getByRole("list", { name: "League" })).getByRole("link", { name: "Odds" }));

    expect(screen.getByTestId("where")).toHaveTextContent("/league/odds");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "League" })).toHaveFocus();
  });

  it("opens league, team, week and notices from the league chip", async () => {
    renderAt("/team");

    await userEvent.click(await screen.findByRole("button", { name: "Colgate Fantasy Football" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Viewing" }));

    expect(sheet.getByRole("radiogroup", { name: "League" })).toBeInTheDocument();
    expect(sheet.getByRole("combobox", { name: "View team" })).toBeInTheDocument();
    expect(sheet.getByRole("combobox", { name: "Choose week" })).toBeInTheDocument();
    expect(await sheet.findByText(/Running without: odds/)).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("holds only week and notices on Home, where the chip reads Both leagues", async () => {
    renderAt("/");

    await userEvent.click(await screen.findByRole("button", { name: "Both leagues" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Viewing" }));

    expect(sheet.getByRole("combobox", { name: "Choose week" })).toBeInTheDocument();
    expect(sheet.queryByRole("radiogroup")).toBeNull();
    expect(sheet.queryByRole("combobox", { name: "View team" })).toBeNull();
  });
});

describe("footer", () => {
  it("links to the model scorecard keeping league, team and week, and shows the data age", () => {
    renderAt("/team/lineup?league=a&team=2&week=6&view=x");

    const link = screen.getByRole("link", { name: "Model scorecard" });
    expect(new URL(link.getAttribute("href") ?? "", "http://x").pathname).toBe("/model");
    expect([...search(link).keys()].sort()).toEqual(["league", "team", "week"]);
    expect(screen.getByText(/Data from Sleeper and nflverse/)).toBeInTheDocument();
  });
});
