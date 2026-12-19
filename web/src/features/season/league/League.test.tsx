import { render, screen, within } from "@testing-library/react";
import { leaguePath, ready } from "@/test/fakeApi";
import userEvent from "@testing-library/user-event";
import type { ApiState } from "@/api/envelope";
import { useState } from "react";
import { LeagueTables } from "./LeagueTables";
import type { LeagueTable } from "./logic";

/** The page keeps the table in its URL; here a state stands in for it. */
function League({ initial = "power" }: { initial?: LeagueTable }) {
  const [table, setTable] = useState<LeagueTable>(initial);
  return <LeagueTables table={table} onTable={setTable} />;
}

let responder: (path: string) => ApiState<unknown>;
vi.mock("@/lib/league", () => ({
  useLeagueApi: (route: string, query?: object) => responder(leaguePath(route, query)),
  useLeague: () => ({ league: "t", leagues: { kind: "ready", data: [{ league_key: "t", current_week: 7 }] } }),
  useLeagueRow: () => ({ league_key: "t", current_week: 7, team_phase: "regular" }),
}));

const team = (roster_id: number, team_name: string, is_me = false) => ({ roster_id, team_name, is_me });
const power = [
  {
    ...team(1, "Lisan", true),
    rank: 2,
    exp_points_week: 140,
    exp_wins: 7.7,
    p_playoffs: 0.76,
    p_title: 0.08,
    sos_remaining: 139,
    sos_rank: 1,
  },
  { ...team(2, "Rival"), rank: 1, exp_points_week: 150, exp_wins: 7.5, p_playoffs: 0.5, p_title: 0.1, sos_remaining: 130, sos_rank: 2 },
];
const luck = [
  { ...team(1, "Lisan", true), weeks: 6, wins: 4, losses: 2, ties: 0, ap_wins: 32, ap_losses: 22, ap_ties: 0, exp_wins: 3.56, luck: 0.44 },
  { ...team(2, "Rival"), weeks: 6, wins: 2, losses: 4, ties: 0, ap_wins: 34, ap_losses: 20, ap_ties: 0, exp_wins: 3.78, luck: -1.78 },
];
const grades = [
  { ...team(1, "Lisan", true), weeks: 6, actual_points: 854.7, optimal_points: 990.9, efficiency: 0.8625, bench_points_left: 136.2 },
];
const teamGrades = ["overall", "QB"].flatMap((position) => [
  { ...team(1, "Lisan", true), position, vor_per_week: 8, depth_per_week: 0.4, score: 1, rank: 1, grade: "A" },
  { ...team(2, "Rival"), position, vor_per_week: 4, depth_per_week: 0.1, score: -1, rank: 2, grade: "C" },
]);
const outcome = (winner: string, loser: string, o: object = {}) => ({
  winner_id: 1,
  loser_id: 2,
  winner,
  loser,
  involves_me: true,
  p_condition: 0.5,
  n_runs: 10000,
  d_playoffs: 0.119,
  d_title: -0.0142,
  ...o,
});
const whatIf = [outcome("Lisan", "Rival"), outcome("Rival", "Lisan", { n_runs: 400 })];

/** Every route the page asks for, ready, with `over` replacing some; any other route fails the test. */
function respond(over: Partial<Record<string, ApiState<unknown>>> = {}) {
  const routes: Partial<Record<string, ApiState<unknown>>> = {
    "power-rankings": ready(power),
    luck: ready(luck),
    "manager-grades": ready(grades),
    "team-grades": ready(teamGrades),
    "what-if?week=7": ready(whatIf),
    ...over,
  };
  responder = (p) => {
    const state = routes[p];
    if (!state) throw new Error(`unlisted route: ${p}`);
    return state;
  };
}

describe("League page", () => {
  it("ready: ranks teams, marks mine in text, shows signed luck and efficiency", async () => {
    respond();
    render(<League />);
    expect(screen.getByRole("list", { name: /Power rankings/ })).toBeInTheDocument();
    expect(screen.getAllByText("Lisan (you)").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("radio", { name: "Luck and all-play" }));
    expect(screen.getByText("+0.44 ▲")).toBeInTheDocument();
    expect(screen.getByText("-1.78 ▼")).toBeInTheDocument();
    expect(screen.getByText("4-2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Lineup efficiency" }));
    expect(screen.getByText("86%")).toBeInTheDocument();
  });
  it("shows one table at a time behind a segmented control, power rankings first", async () => {
    respond();
    render(<League />);
    const control = screen.getByRole("radiogroup", { name: "League table" });
    expect(
      within(control)
        .getAllByRole("radio")
        .map((t) => t.textContent),
    ).toEqual(["Power rankings", "Schedule strength", "Positional strength", "Luck and all-play", "Lineup efficiency", "What if"]);
    expect(screen.getByRole("radio", { name: "Power rankings" })).toBeChecked();
    expect(screen.getByRole("heading", { level: 2, name: "Power rankings" })).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Positional strength by team" })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Positional strength" }));
    expect(screen.getByRole("table", { name: "Positional strength by team" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Power rankings" })).toBeNull();
  });
  it("moves between tables with the arrow keys", async () => {
    respond();
    render(<League />);
    await userEvent.click(screen.getByRole("radio", { name: "Power rankings" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Schedule strength" })).toHaveFocus();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("heading", { level: 2, name: "Remaining schedule strength" })).toBeInTheDocument();
  });
  it("shows the positional strength grid with its measure and weighting", async () => {
    respond();
    render(<League />);
    await userEvent.click(screen.getByRole("radio", { name: "Positional strength" }));
    expect(screen.getByRole("table", { name: "Positional strength by team" })).toBeInTheDocument();
    const section = screen.getByRole("region", { name: "Positional strength" });
    await userEvent.click(within(section).getByRole("button", { name: "How this is calculated" }));
    expect(screen.getByText(/above a free-agent stand-in.*75% starters, 25% bench depth/)).toBeInTheDocument();
  });
  it("what-if shows deltas for a well-sampled outcome and hides a thin one with a note", async () => {
    respond();
    render(<League />);
    await userEvent.click(screen.getByRole("radio", { name: "What if" }));
    expect(screen.getByText("+11.9 ▲")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Rival wins" }));
    expect(screen.queryByText("+11.9 ▲")).toBeNull();
    expect(screen.getByText(/only 400 of the simulated seasons/)).toBeInTheDocument();
  });
  it("what-if with no matchups says so", async () => {
    respond({ "what-if?week=7": ready([]) });
    render(<League />);
    await userEvent.click(screen.getByRole("radio", { name: "What if" }));
    expect(screen.getByText(/No matchups to test/)).toBeInTheDocument();
  });
  it("loading, running, no_data and error", () => {
    const cases: [ApiState<unknown>, RegExp][] = [
      [{ kind: "loading" }, /Loading/],
      [{ kind: "running", startedAt: null }, /Working/],
      [{ kind: "no_data", message: "No league yet." }, /No league yet/],
      [{ kind: "error", error: { message: "boom", code: null } }, /boom/],
    ];
    for (const [state, text] of cases) {
      respond({ "power-rankings": state, luck: state, "manager-grades": state, "team-grades": state, "what-if?week=7": state });
      const { unmount } = render(<League />);
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
      unmount();
    }
  });
  it("empty power rankings say so and leave the other sections", async () => {
    respond({ "power-rankings": ready([]) });
    render(<League />);
    expect(screen.getByText("Nothing to show yet.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Schedule strength" }));
    expect(screen.getByText("Nothing to show yet.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Luck and all-play" })).toBeInTheDocument();
  });
  it("a failing section reports its own error and leaves the rest", async () => {
    respond({ luck: { kind: "error", error: { message: "luck broke", code: null } } });
    render(<League />);
    expect(screen.getByRole("list", { name: /Power rankings/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Luck and all-play" }));
    expect(screen.getByText(/luck broke/)).toBeInTheDocument();
  });
});
