import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link } from "react-router";
import { TopBar } from "./TopBar";
import { HEALTH, ME, STATUS_FINE, okReply, stubApi } from "@/test/fakeApi";
import { renderWithProviders } from "@/test/render";
import { Where } from "@/test/stubPage";

const LEAGUES = [
  { league_key: "a", name: "Colgate" },
  { league_key: "b", name: "YinzBurgh" },
];
const TEAMS = [
  { roster_id: 1, team_name: "Mine", is_me: true },
  { roster_id: 2, team_name: "Theirs", is_me: false },
];

beforeEach(() => {
  stubApi(({ url }) =>
    url === "/api/status"
      ? okReply(STATUS_FINE)
      : url === "/api/leagues"
        ? okReply(LEAGUES)
        : url === "/api/leagues/a/teams"
          ? okReply(TEAMS)
          : url === "/api/stat/health"
            ? Response.json(HEALTH)
            : url === "/api/auth/me" // the warnings chip asks who is signed in
              ? okReply(ME.friend)
              : undefined,
  );
  window.localStorage.clear();
});

function renderBar(entry: string) {
  renderWithProviders(
    <>
      <TopBar />
      <Where />
    </>,
    { route: entry, league: true, team: true },
  );
}

describe("TopBar Ask box", () => {
  it("opens /ask?q= keeping league, team and week, dropping other page keys", async () => {
    renderBar("/team/lineup?league=a&team=2&week=3&view=x");

    await userEvent.type(screen.getByRole("textbox", { name: "Ask a question" }), "start Kelce or Kittle{Enter}");

    const where = new URL(screen.getByTestId("where").textContent ?? "", "http://x");
    expect(where.pathname).toBe("/ask");
    expect(where.searchParams.get("q")).toBe("start Kelce or Kittle");
    expect(where.searchParams.get("league")).toBe("a");
    expect(where.searchParams.get("team")).toBe("2");
    expect(where.searchParams.get("week")).toBe("3");
    expect(where.searchParams.has("view")).toBe(false);
  });

  it("does nothing for an empty question", async () => {
    renderBar("/team/lineup?league=a");

    await userEvent.type(screen.getByRole("textbox", { name: "Ask a question" }), "   {Enter}");

    expect(screen.getByTestId("where").textContent).toBe("/team/lineup?league=a");
  });
});

describe("TopBar team select", () => {
  const query = () => new URLSearchParams(screen.getByTestId("where").textContent?.split("?")[1]);

  it("writes another team's id to ?team=", async () => {
    renderBar("/team/lineup?league=a");
    const select = screen.getByRole("combobox", { name: "View team" });
    await waitFor(() => expect(select).toBeEnabled());
    await userEvent.click(select);
    await userEvent.click(await screen.findByRole("option", { name: "Theirs" }));
    expect(query().get("team")).toBe("2");
  });

  it("clears ?team= when you choose your own team", async () => {
    renderBar("/team/lineup?league=a&team=2");
    const select = screen.getByRole("combobox", { name: "View team" });
    await waitFor(() => expect(select).toBeEnabled());
    await userEvent.click(select);
    await userEvent.click(await screen.findByRole("option", { name: /Mine/ }));
    expect(query().has("team")).toBe(false);
  });
});

describe("TopBar week select", () => {
  it("writes ?week= when a week is chosen", async () => {
    renderBar("/team/lineup?league=a");

    await waitFor(() => expect(screen.getByRole("combobox", { name: "Choose week" })).toBeEnabled());
    await userEvent.click(screen.getByRole("combobox", { name: "Choose week" }));
    await userEvent.click(await screen.findByRole("option", { name: "Week 7" }));

    expect(new URLSearchParams(screen.getByTestId("where").textContent?.split("?")[1]).get("week")).toBe("7");
  });

  it.each(["/team", "/team/lineup", "/team/lineup/"])("is enabled on %s", async (path) => {
    renderBar(`${path}?league=a`);
    const select = screen.getByRole("combobox", { name: "Choose week" });
    await waitFor(() => expect(select).toBeEnabled());
    expect(select).not.toHaveAttribute("aria-disabled");
    expect(select).not.toHaveAccessibleDescription();
  });

  it.each([
    "/",
    "/scores",
    "/team/weeks",
    "/team/roster",
    "/team/since",
    "/moves",
    "/moves/waivers",
    "/league",
    "/league/odds",
    "/league/tables",
    "/players/find",
    "/ask",
  ])("on %s stays focusable but unavailable, and says it shows the current week", async (path) => {
    renderBar(`${path}?league=a`);
    const select = screen.getByRole("combobox", { name: "Choose week" });
    await waitFor(() => expect(select).toBeEnabled()); // reachable by keyboard once the leagues load
    expect(select).toHaveAttribute("aria-disabled", "true");
    expect(select).toHaveAccessibleDescription("This page shows the current week");
    expect(select).toHaveAttribute("title", "This page shows the current week");

    await userEvent.click(select);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByTestId("where").textContent).toBe(`${path}?league=a`);
  });

  it("does not open later when it was clicked while unavailable and the reader then goes to a week page", async () => {
    renderWithProviders(
      <>
        <TopBar />
        <Link to="/team/lineup?league=a">Lineup</Link>
        <Where />
      </>,
      { route: "/league?league=a", league: true, team: true },
    );
    const select = screen.getByRole("combobox", { name: "Choose week" });
    await waitFor(() => expect(select).toBeEnabled());
    await userEvent.click(select);
    await userEvent.click(screen.getByRole("link", { name: "Lineup" }));
    await waitFor(() => expect(select).not.toHaveAttribute("aria-disabled"));
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});

describe("TopBar row", () => {
  it("holds the league switch, team, week, Ask and no team name or Updated line", async () => {
    renderBar("/team/lineup?league=a");

    expect(await screen.findByRole("radiogroup", { name: "League" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "View team" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Choose week" })).toBeInTheDocument();
    expect(screen.queryByText(/Updated/)).toBeNull();
    expect(screen.queryByText("Mine")).toBeNull();
  });

  it("reads Both leagues on Home, with no team select", async () => {
    renderBar("/");

    expect(await screen.findByText("Both leagues")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "View team" })).toBeNull();
    expect(screen.getByRole("combobox", { name: "Choose week" })).toBeInTheDocument();
  });
});
