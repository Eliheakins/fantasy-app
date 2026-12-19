import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ApiState } from "@/api/envelope";
import { LeagueSummaries } from "@/features/thisweek/leagues/LeagueSummary";
import { ready } from "@/test/fakeApi";
import { SEASON_ODDS } from "@/test/seasonOdds";
import League from "./League";

let homeLeague: object = {};
const { byRoute } = vi.hoisted(() => {
  const state = (data: unknown): ApiState<unknown> => ({ kind: "ready", data });
  return {
    byRoute: (route: string): ApiState<unknown> =>
      route.endsWith("season-odds") ? state(SEASON_ODDS) : route.endsWith("digest") ? state({ odds_change: [] }) : state([]),
  };
});
vi.mock("@/lib/league", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/league")>()),
  useLeague: () => ({ league: "a", setLeague: () => {} }),
  useAllLeagues: () =>
    ready([{ league_key: "a", name: "Alpha", team_name: "Lisan", wins: 4, losses: 5, record: "4-5", points_for: 1, ...homeLeague }]),
  useLeagueApi: byRoute,
  useLeagueQuery: (_key: string, route: string) => byRoute(route),
}));
vi.mock("@/features/thisweek/GameDay", () => ({ useLiveStatus: () => ({ live: false, intervalMs: 1 }), LeagueGameDay: () => null }));

const renderHome = () =>
  render(
    <MemoryRouter>
      <LeagueSummaries />
    </MemoryRouter>,
  );

beforeEach(() => {
  homeLeague = {};
});

describe("season odds on Home and League", () => {
  it("render the same odds as the same strings, one decimal under 10%", () => {
    const home = render(
      <MemoryRouter>
        <LeagueSummaries />
      </MemoryRouter>,
    );
    const homeValues = within(screen.getByRole("article"))
      .getAllByRole("definition")
      .map((d) => d.textContent ?? "");
    expect(homeValues.slice(0, 3)).toEqual(["44%", "6.3%", "4.7%"]);
    home.unmount();

    render(
      <MemoryRouter>
        <League />
      </MemoryRouter>,
    );
    const leagueText = screen.getByRole("heading", { level: 1 }).textContent + (screen.getByText(/A bye is/).textContent ?? "");
    for (const value of homeValues.slice(0, 3)) expect(leagueText).toContain(value);
  });

  it("on Home in my playoffs show the title chance alone and the playoff label where the score would be", () => {
    homeLeague = { current_week: 15, playoff_week_start: 15, team_phase: "bye", playoff_label: "Bye this round" };
    renderHome();
    const card = within(screen.getByRole("article"));
    expect(card.getAllByRole("term").map((t) => t.textContent)).toEqual(["Win the title"]);
    expect(card.getByRole("definition")).toHaveTextContent("4.7%");
    expect(card.getByText("Bye this round")).toBeInTheDocument();
  });

  it("on Home once I am eliminated say so instead of the odds", () => {
    homeLeague = { current_week: 16, playoff_week_start: 15, team_phase: "eliminated", playoff_label: "Eliminated" };
    renderHome();
    const card = within(screen.getByRole("article"));
    expect(card.getByText("You are out of the playoffs")).toBeInTheDocument();
    expect(card.queryAllByRole("term")).toHaveLength(0);
  });
});
