import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import Home from "./Home";
import Players from "./Players";
import Season from "./Season";

vi.mock("@/lib/league", () => ({
  // the routes the page shells read themselves, all loading; their sections are stubbed
  useLeagueApi: (route: string, query?: object) =>
    onlyRoutes({ "season-odds": { kind: "loading" }, digest: { kind: "loading" } })(leaguePath(route, query)),
  useLeague: () => ({ league: "a", leagues: { kind: "ready", data: [{ league_key: "a", name: "L", current_week: 9 }] } }),
}));
vi.mock("@/features/thisweek/leagues/LeagueSummary", async () => ({
  LeagueSummaries: (await import("@/test/stubPage")).stubSection("leagues"),
}));
vi.mock("@/features/thisweek/ThisWeekBoard", async () => ({ ThisWeekBoard: (await import("@/test/stubPage")).stubSection("board") }));
vi.mock("@/features/season/outlook/OutlookView", async () => ({ OutlookView: (await import("@/test/stubPage")).stubSection("outlook") }));
vi.mock("@/features/season/WhatYouNeed", async () => ({ WhatYouNeed: (await import("@/test/stubPage")).stubSection("need") }));
vi.mock("@/features/season/RootFor", async () => ({ RootForSection: (await import("@/test/stubPage")).stubSection("root for") }));
vi.mock("@/features/season/SeasonOdds", async () => ({ SeasonOdds: (await import("@/test/stubPage")).stubSection("odds chart") }));
vi.mock("@/features/season/league/LeagueView", async () => ({ LeagueView: (await import("@/test/stubPage")).stubSection("league") }));
vi.mock("@/features/players/PlayersView", async () => ({ PlayersView: (await import("@/test/stubPage")).stubSection("players") }));

describe("composed pages", () => {
  it.each([
    ["What should I do this week?", Home],
    ["Season", Season],
    ["Your players", Players],
  ])("%s has exactly one h1", (title, Page) => {
    render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  });

  it("the eyebrow shows the selected week on Season", () => {
    render(
      <MemoryRouter initialEntries={["/season?week=4"]}>
        <Season />
      </MemoryRouter>,
    );
    expect(screen.getByText("Season · Week 4 · L")).toBeInTheDocument();
  });
});
