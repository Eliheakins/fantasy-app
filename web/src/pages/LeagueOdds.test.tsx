import { render, screen, within } from "@testing-library/react";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes, ready } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import LeagueOdds from "./LeagueOdds";
import { SEASON_ODDS } from "@/test/seasonOdds";

const run = (run_at: string, week: number, mine: number) => [
  { run_at, roster_id: 1, team_name: "Lisan", p_playoffs: mine, p_title: 0.1, as_of_week: week },
  { run_at, roster_id: 2, team_name: "Rival", p_playoffs: 0.6, p_title: 0.1, as_of_week: week },
];
const match = { m: 1, place: null, winner: null, is_mine: true, t1_p_win: 0.6, t2_p_win: 0.4 };
const side = (roster_id: number, team_name: string, seed: number) => ({ roster_id, team_name, seed, from_kind: null, from_m: null });
let bracket: ApiState<unknown>;
let teamPhase: string;
vi.mock("@/lib/league", () => ({
  usePlayoffTeams: () => 6,
  useLeagueRow: () => ({ current_week: 15, playoff_week_start: 15, team_phase: teamPhase, playoff_label: null }),
  useLeagueApi: (route: string, query?: object) =>
    onlyRoutes({
      "season-odds": ready(SEASON_ODDS),
      "odds-history": ready([...run("r7", 7, 0.78), ...run("r8", 8, 0.75), ...run("r9", 9, 0.44)]),
      "season-events": ready([{ kind: "injury", when: "2026-11-01", run_at: "r9", label: "Rhamondre Stevenson listed Out" }]),
      seeds: ready([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => ({ seed, p: 0.1 }))),
      bracket,
    })(leaguePath(route, query)),
}));

beforeEach(() => {
  bracket = { kind: "no_data", message: "Not set" };
  teamPhase = "regular";
});

describe("League odds page", () => {
  it("opens on my odds by week as the key panel, then season odds and where I finish, under a hidden h1", () => {
    const { container } = render(<LeagueOdds />);
    expectPageShape(container, ["Your playoff odds by week", "Season odds", "Where you finish"], { hiddenH1: "Odds" });
    expect(screen.getByRole("region", { name: "Your playoff odds by week" })).toHaveClass("key-panel");
    expect(screen.queryByRole("heading", { name: "Playoff bracket" })).toBeNull();
  });

  it("drops the all-teams line chart: every team's odds stay in the Season odds table", () => {
    render(<LeagueOdds />);
    expect(screen.queryByRole("img", { name: /every team/ })).toBeNull();
    expect(screen.getByRole("rowheader", { name: "Rival" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Your season events" })).toHaveTextContent("Week 9 Injury: Rhamondre Stevenson listed Out");
  });

  it("adds the playoff bracket last once it has data", () => {
    bracket = ready({ rounds: [{ round: 1, weeks: [15], matches: [{ ...match, t1: side(1, "Lisan", 3), t2: side(2, "Rival", 6) }] }] });
    const { container } = render(<LeagueOdds />);
    expectPageShape(container, ["Your playoff odds by week", "Season odds", "Where you finish", "Playoff bracket"]);
    expect(screen.getByText(/seed 3 Lisan \(you\) vs seed 6 Rival/i)).toBeInTheDocument();
  });

  it("in my playoffs shows the bracket, then every team's title chance ranked by it, without the settled seed panels", () => {
    teamPhase = "bye";
    bracket = ready({ rounds: [{ round: 1, weeks: [15], matches: [{ ...match, t1: side(1, "Lisan", 3), t2: side(2, "Rival", 6) }] }] });
    const { container } = render(<LeagueOdds />);
    expectPageShape(container, ["Playoff bracket", "Title odds"], { hiddenH1: "Odds" });
    const table = screen.getByRole("table", { name: /ranked by chance to win the title/ });
    expect(
      within(table)
        .getAllByRole("rowheader")
        .map((h) => h.textContent),
    ).toEqual(["Rival", "Lisan (you)"]);
    expect(within(table).queryByRole("columnheader", { name: "Make playoffs" })).toBeNull();
    expect(screen.queryByText("You are out of the playoffs")).toBeNull();
  });

  it("once I am eliminated says so above the bracket", () => {
    teamPhase = "eliminated";
    render(<LeagueOdds />);
    expect(screen.getByText("You are out of the playoffs")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Your playoff odds by week" })).toBeNull();
  });
});
