import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import League from "./League";

const ready = (data: unknown): ApiState<unknown> => ({ kind: "ready", data }) as ApiState<unknown>;
const odds = [
  { roster_id: 1, team_name: "Lisan", p_playoffs: 0.44, p_bye: 0.06, p_title: 0.05, exp_wins: 7, is_me: true },
  { roster_id: 2, team_name: "Rival", p_playoffs: 0.4, p_bye: 0.1, p_title: 0.05, exp_wins: 7, is_me: false },
];
const need = [0, 1, 2, 3].map((wins) => ({ n_games: 3, wins, n_runs: 5000, p_condition: 0.25, p_playoffs: 0.1 + 0.3 * wins }));
const outcome = (winner: number, loser: number, d: number) => ({
  winner_id: winner,
  loser_id: loser,
  winner: `Team ${winner}`,
  loser: `Team ${loser}`,
  involves_me: false,
  p_condition: 0.5,
  n_runs: 7279,
  d_playoffs: d,
  d_title: 0,
});
let schedule: ApiState<unknown>;
vi.mock("@/lib/league", () => ({
  useLeague: () => ({ league: "a" }),
  useLeagueApi: (route: string, query?: object) =>
    onlyRoutes({
      "season-odds": ready(odds),
      digest: ready({ odds_change: [{ is_me: true, d_playoffs: -0.305 }] }),
      "win-needs": ready(need),
      "what-if?week=0": ready([outcome(5, 6, 0.003), outcome(6, 5, -0.002)]),
      schedule,
    })(leaguePath(route, query)),
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <League />
    </MemoryRouter>,
  );

beforeEach(() => {
  schedule = ready([{ week: 10, opponent: "Rival", my_points: 120, their_points: 118, win_chance: 0.52 }]);
});

describe("League overview page", () => {
  it("answers with the playoff odds and their change, then the key panel and the schedule", () => {
    const { container } = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "44% to make the playoffs" })).toBeInTheDocument();
    expect(screen.getByText(/-30\.5/)).toBeInTheDocument();
    expectPageShape(container, ["What you need", "Who to root for", "Your remaining schedule"]);
  });

  it("puts what you need and who to root for side by side in the one key panel", () => {
    renderPage();
    const panel = screen.getByRole("region", { name: "What you need and who to root for" });
    expect(panel).toHaveClass("key-panel", "md:grid-cols-[3fr_2fr]");
    expect(within(panel).getByRole("heading", { name: "What you need" })).toBeInTheDocument();
    expect(within(panel).getByRole("heading", { name: "Who to root for" })).toBeInTheDocument();
    expect(panel).toHaveTextContent("Root for Team 5 over Team 6");
  });

  it("shows the remaining schedule with a win-chance bar per week", () => {
    renderPage();
    const section = screen.getByRole("region", { name: "Your remaining schedule" });
    expect(within(section).getByRole("img", { name: "Win probability 52%" })).toBeInTheDocument();
  });

  it("keeps the schedule section and says why when it fails or is still running", () => {
    schedule = { kind: "error", error: { message: "boom", code: null } };
    const { unmount } = renderPage();
    const section = screen.getByRole("region", { name: "Your remaining schedule" });
    expect(within(section).getByRole("alert")).toHaveTextContent("boom");
    unmount();
    schedule = { kind: "running", startedAt: null };
    renderPage();
    expect(within(screen.getByRole("region", { name: "Your remaining schedule" })).getByRole("status")).toHaveTextContent(/Working/);
  });

  it("leaves the schedule out when no weeks are left", () => {
    schedule = ready([]);
    renderPage();
    expect(screen.queryByRole("heading", { name: "Your remaining schedule" })).toBeNull();
  });
});
