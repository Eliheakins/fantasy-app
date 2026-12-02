import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { AppShell } from "./AppShell";
import { PageHeader } from "@/components/PageHeader";
import { rememberExplore } from "@/stat/react/routeMemory";
import { NAV_TABS } from "@/nav";
import { ME, STATUS_FINE, errorReply, okReply, stubRoutes } from "@/test/fakeApi";
import { Where } from "@/test/stubPage";
import { renderWithProviders } from "@/test/render";

const FIVE = ["Home", "My team", "Adds & trades", "League", "Players"];
const STATUS = { ...STATUS_FINE, missing_layers: ["odds"] };
const body = (data: unknown) => okReply(data).body;
const ADMIN_ME = { "/api/auth/me": body(ME.admin) };
const LEAGUES = [
  { league_key: "a", name: "Colgate Fantasy Football" },
  { league_key: "b", name: "YinzBurgh" },
];

/** Answer the shell's own GETs, with `bodies` in place of any of them. */
function stubShell(bodies: Record<string, object | (() => object)> = {}) {
  stubRoutes({
    "/api/status": body(STATUS),
    "/api/leagues": body(LEAGUES),
    "/api/leagues/a/teams": body([
      { roster_id: 1, team_name: "Mine", is_me: true },
      { roster_id: 2, team_name: "Theirs", is_me: false },
    ]),
    "/api/auth/me": body(ME.friend),
    "/api/stat/health": errorReply("no_data", "No stat data").body, // the notices then read no stat health
    ...bodies,
  });
}

beforeEach(() => {
  stubShell();
  window.localStorage.clear();
  rememberExplore("");
});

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

  it("shows the admin the warnings as a chip that links to the Admin page, with no full-width notice bar", async () => {
    stubShell(ADMIN_ME);
    renderAt("/team");

    expect(await screen.findByRole("link", { name: "1 warning" })).toHaveAttribute("href", "/admin");
    expect(screen.queryByRole("button", { name: /^\d+ warning|details|notice/i })).toBeNull();
  });

  it("shows a friend no warnings chip", async () => {
    renderAt("/team");

    await screen.findByRole("button", { name: /league settings/ });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("link", { name: /warning/ })).toBeNull();
    expect(screen.queryByText(/Running without/)).toBeNull();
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
      // Home covers both leagues, so it never carries a viewed team
      const keys = link.textContent === "Home" ? ["league", "week"] : ["league", "team", "week"];
      expect([...search(link).keys()].sort()).toEqual(keys);
      expect(search(link).get("week")).toBe("6");
    }
  });

  it("drop the viewed team on the way to Home", () => {
    renderAt("/team?league=a&team=3&week=4");

    expect(desktop().getByRole("link", { name: "Home" })).toHaveAttribute("href", "/?league=a&week=4");
    expect(desktop().getByRole("link", { name: "League" })).toHaveAttribute("href", "/league?league=a&team=3&week=4");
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

describe("viewed team on Home", () => {
  it("shows the Viewing as banner and title on a team page", async () => {
    renderAt("/team?league=a&team=2");

    expect(await screen.findByText("Viewing as Theirs")).toBeInTheDocument();
    await waitFor(() => expect(document.title).toContain("Theirs"));
  });

  it("ignores a team in the URL on Home, which covers both leagues", async () => {
    renderAt("/?league=a&team=2");

    await screen.findByRole("button", { name: /^Both leagues/ });
    await waitFor(() => expect(document.title).toBe("Home · Fantasy"));
    expect(screen.queryByText(/Viewing as/)).toBeNull();
  });
});

describe("league load failure", () => {
  it("says the leagues did not load, with the error and a retry, instead of leaving pages loading", async () => {
    let fail = true;
    stubShell({ "/api/leagues": () => (fail ? errorReply("boom", "Server exploded").body : body(LEAGUES)) });
    renderAt("/team");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Leagues did not load");
    expect(alert).toHaveTextContent("Server exploded");

    fail = false;
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(screen.queryByText("Leagues did not load")).toBeNull());
    expect(screen.getAllByRole("radiogroup", { name: "League" }).length).toBeGreaterThan(0);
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

    const opener = screen.getByRole("button", { name: "My team pages" });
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
    expect(screen.getByRole("button", { name: "League pages" })).toHaveFocus();
  });

  it("closes the page list on Escape and returns focus to the tab name", async () => {
    renderAt("/team/lineup");

    const opener = screen.getByRole("button", { name: "My team pages" });
    await userEvent.click(opener);
    await screen.findByRole("dialog", { name: "Go to" });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener).toHaveFocus();
  });

  it("closes the league sheet on Escape and returns focus to the league chip", async () => {
    renderAt("/team");

    const opener = await screen.findByRole("button", { name: /^Colgate Fantasy Football, league settings/ });
    await userEvent.click(opener);
    await screen.findByRole("dialog", { name: "Viewing" });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener).toHaveFocus();
  });

  it("names the page list Admin on /admin, a titled route outside the tabs", () => {
    renderAt("/admin");
    expect(screen.getByRole("button", { name: "Admin pages" })).toBeInTheDocument();
  });

  it("names the page list Menu on a route with no title", () => {
    renderAt("/somewhere-else");
    expect(screen.getByRole("button", { name: "Menu pages" })).toBeInTheDocument();
  });

  it("opens league, team, week and, for the admin, a warnings link from the league chip", async () => {
    stubShell(ADMIN_ME);
    renderAt("/team");

    await userEvent.click(await screen.findByRole("button", { name: /^Colgate Fantasy Football, league settings/ }));
    const sheet = within(await screen.findByRole("dialog", { name: "Viewing" }));

    expect(sheet.getByRole("radiogroup", { name: "League" })).toBeInTheDocument();
    expect(sheet.getByRole("combobox", { name: "View team" })).toBeInTheDocument();
    expect(sheet.getByRole("combobox", { name: "Choose week" })).toBeInTheDocument();
    expect(sheet.queryByText(/Running without/)).toBeNull();

    await userEvent.click(await sheet.findByRole("link", { name: "1 warning" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/admin");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("holds no warnings for a friend", async () => {
    renderAt("/team");

    await userEvent.click(await screen.findByRole("button", { name: /^Colgate Fantasy Football, league settings/ }));
    const sheet = within(await screen.findByRole("dialog", { name: "Viewing" }));
    await new Promise((r) => setTimeout(r, 0));

    expect(sheet.queryByRole("link")).toBeNull();
    expect(sheet.queryByText(/warning|Running without/)).toBeNull();
  });

  it("holds only week and notices on Home, where the chip reads Both leagues", async () => {
    renderAt("/");

    await userEvent.click(await screen.findByRole("button", { name: /^Both leagues, league settings/ }));
    const sheet = within(await screen.findByRole("dialog", { name: "Viewing" }));

    expect(sheet.getByRole("combobox", { name: "Choose week" })).toBeInTheDocument();
    expect(sheet.queryByRole("radiogroup")).toBeNull();
    expect(sheet.queryByRole("combobox", { name: "View team" })).toBeNull();
  });
});

describe("phone league chip", () => {
  const chip = () => screen.findByRole("button", { name: /league settings/ });

  it("marks warnings for the admin with an amber dot and says how many", async () => {
    stubShell(ADMIN_ME);
    renderAt("/team");

    await waitFor(async () => expect(await chip()).toHaveAccessibleName("Colgate Fantasy Football, league settings, 1 warning"));
    expect((await chip()).querySelector("[data-notice-dot]")).not.toBeNull();
  });

  it("has no marker for a friend, whatever the data", async () => {
    renderAt("/team");

    await waitFor(async () => expect(await chip()).toHaveAccessibleName("Colgate Fantasy Football, league settings"));
    await new Promise((r) => setTimeout(r, 0));
    expect((await chip()).querySelector("[data-notice-dot]")).toBeNull();
  });

  it("has no marker when the data is fine", async () => {
    stubShell({ ...ADMIN_ME, "/api/status": body(STATUS_FINE) });
    renderAt("/team");

    await waitFor(async () => expect(await chip()).toHaveAccessibleName("Colgate Fantasy Football, league settings"));
    expect((await chip()).querySelector("[data-notice-dot]")).toBeNull();
  });

  it("names a league without a name by its key, the same text as the switch", async () => {
    stubShell({
      "/api/leagues": body([{ league_key: "9876", name: null }]),
      "/api/leagues/9876/teams": body([{ roster_id: 1, team_name: "Mine", is_me: true }]),
    });
    renderAt("/team");

    expect(await screen.findByRole("button", { name: /^9876, league settings/ })).toBeInTheDocument();
    expect(screen.getAllByText("9876").length).toBeGreaterThanOrEqual(2); // the band's switch reads the same
    expect(screen.queryByRole("button", { name: /^Leagues, league settings/ })).toBeNull();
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
