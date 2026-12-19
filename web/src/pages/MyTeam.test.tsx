import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { ApiState } from "@/api/envelope";
import { row as matchup } from "@/lib/scoreboardFixtures";
import { leaguePath, onlyRoutes, ready } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";

let routes: Record<string, ApiState<unknown>>;
let rowExtra: object = {};
vi.mock("@/lib/league", () => ({
  useLeague: () => ({ league: "x", leagues: { kind: "loading" } }),
  useLeagueRow: () => ({ league_key: "x", league_id: "99", record: "4-5", current_week: 15, playoff_week_start: 15, ...rowExtra }),
  useLeagueApi: (route: string, query?: object) => onlyRoutes(routes)(leaguePath(route, query)),
}));
import MyTeam from "./MyTeam";
import { SEASON_ODDS } from "@/test/seasonOdds";

const player = (id: string, o: object = {}) => ({
  slot: "RB",
  gsis_id: id,
  full_name: `Player ${id}`,
  position: "RB",
  projection: 10,
  p10: 4,
  p90: 18,
  starting_now: true,
  recommended: true,
  locked: false,
  actual: 0,
  game: "Sun",
  change: "",
  ...o,
});
const lineup = [player("cook", { full_name: "James Cook", slot: "FLEX", change: "Start" }), player("bern", { recommended: false })];
const live = matchup({ team_name: "Lisan", is_me: true, points: 40, projected: 110 }, { team_name: "Seals", points: 60, projected: 120 });
const digest = {
  odds_change: [
    {
      roster_id: 1,
      team_name: "Lisan",
      is_me: true,
      as_of_week: 9,
      prev_as_of_week: 8,
      p_playoffs: 0.44,
      p_title: 0.05,
      d_playoffs: -0.305,
      d_title: 0,
    },
  ],
};

beforeEach(() => {
  rowExtra = { team_phase: "regular" };
  routes = {
    "lineup?week=1": ready(lineup),
    "win-probability?week=1": { kind: "running", startedAt: null },
    "scoreboard?week=1": ready([live]),
    actions: ready([{ kind: "Waiver", text: "Add Geno Smith, drop Germie Bernard (+4.6 points)", delta_points: 4.6 }]),
    "season-odds": ready(SEASON_ODDS),
    digest: ready(digest),
  };
});

const show = () =>
  render(
    <MemoryRouter initialEntries={["/team"]}>
      <MyTeam />
    </MemoryRouter>,
  );

describe("My team overview", () => {
  test("answers with the lineup, then the one move to make, then season odds beside this week", () => {
    const { container } = show();
    expect(screen.getByRole("heading", { level: 1, name: "Start James Cook at Flex" })).toBeInTheDocument();
    expect(screen.getByText(/This lineup projects/)).toBeInTheDocument();
    expectPageShape(container, ["Do this now", "Season odds", "This week"]);
    expect(container.querySelector(".page-pair")).toContainElement(screen.getByRole("heading", { name: "This week" }));
  });

  test("the key panel holds the top action with its kind, effect and a way to Sleeper", () => {
    show();
    const panel = screen.getByRole("region", { name: "Do this now" });
    expect(panel.className).toContain("key-panel");
    expect(within(panel).getByText("Waiver")).toBeInTheDocument();
    expect(within(panel).getByText("Add Geno Smith, drop Germie Bernard")).toBeInTheDocument();
    expect(within(panel).getByText("+4.6 ▲")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: /Open in Sleeper/ })).toHaveAttribute("href", "https://sleeper.com/leagues/99");
  });

  test("says nothing stands out when no action clears the noise", () => {
    routes.actions = ready([{ kind: "Waiver", text: "Add X: +0.2 points", delta_points: 0.2 }]);
    show();
    expect(within(screen.getByRole("region", { name: "Do this now" })).getByText(/Nothing stands out/)).toBeInTheDocument();
  });

  test("season odds carry the playoff change since last week and the record", () => {
    show();
    const odds = screen.getByRole("region", { name: "Season odds" });
    expect(within(odds).getByText("44%")).toBeInTheDocument();
    expect(within(odds).getByRole("button", { name: /-30\.5.*what drives this/ })).toBeInTheDocument();
    expect(within(odds).getByText(/since week 8/)).toBeInTheDocument();
    expect(within(odds).getByText("4-5 so far")).toBeInTheDocument();
  });

  test("this week draws one bar per team, live points solid and the projected rest lighter", () => {
    show();
    const week = screen.getByRole("region", { name: "This week" });
    expect(within(week).getByText("Points so far, with the projected rest lighter.")).toBeInTheDocument();
    expect(within(week).getByRole("img", { name: "Lisan 40.0 so far, 110.0 projected, 60% to win" })).toBeInTheDocument();
    expect(within(week).getByRole("img", { name: "Seals 60.0 so far, 120.0 projected, 40% to win" })).toBeInTheDocument();
  });

  test("a finished week states the result as the headline", () => {
    routes["scoreboard?week=1"] = ready([{ ...live, week: 1, status: "Final" }]);
    show();
    expect(screen.getByRole("heading", { level: 1, name: "Week 1 is over: lost 40.0 to 60.0" })).toBeInTheDocument();
    expect(screen.getByText("Final score.")).toBeInTheDocument();
  });

  test("says the win chance is still being simulated instead of dropping it", () => {
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Win chances are still being simulated. Showing expected points for now.");
  });

  test("says the win chance did not load when the simulation fails", () => {
    routes["win-probability?week=1"] = { kind: "error", error: { message: "sim broke", code: null } };
    show();
    expect(screen.getByRole("alert")).toHaveTextContent("Win chances did not load: sim broke");
  });

  test("draws both bars when the two teams share a name", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    routes["scoreboard?week=1"] = ready([
      matchup({ team_name: "Same", is_me: true, points: 40, projected: 110 }, { team_name: "Same", points: 60, projected: 120 }),
    ]);
    show();
    expect(within(screen.getByRole("region", { name: "This week" })).getAllByRole("img")).toHaveLength(2);
    expect(errors.mock.calls.flat().join(" ")).not.toMatch(/same key/);
  });

  test("says what the lineup state is while there is no lineup", () => {
    routes["lineup?week=1"] = { kind: "no_data", message: "No lineup yet." };
    show();
    expect(screen.getByRole("heading", { level: 1, name: "My team" })).toBeInTheDocument();
    expect(screen.getByText("No lineup yet.")).toBeInTheDocument();
  });

  test("in my playoffs the season odds are the title chance with its change, and a bye says so beside them", () => {
    rowExtra = { team_phase: "bye", playoff_label: "Bye this round" };
    routes = { ...routes, "scoreboard?week=1": ready([]) };
    render(
      <MemoryRouter>
        <MyTeam />
      </MemoryRouter>,
    );
    const odds = within(screen.getByRole("region", { name: "Season odds" }));
    expect(odds.getAllByRole("term").map((t) => t.textContent)).toEqual(["Win the title"]);
    expect(odds.getByText(/pp since week 8/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "This week" })).getByText("Bye this round")).toBeInTheDocument();
  });
});
