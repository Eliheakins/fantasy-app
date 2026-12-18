import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes, ready } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import League from "./League";
import { SEASON_ODDS } from "@/test/seasonOdds";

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
let seasonOdds: ApiState<unknown>;
let digest: ApiState<unknown>;
let teamPhase: string | null;
const bracket = ready({
  rounds: [
    {
      round: 1,
      weeks: [15],
      matches: [
        {
          m: 1,
          place: null,
          winner: null,
          t1: { roster_id: 1, team_name: "Lisan", seed: 3, from_kind: null, from_m: null },
          t2: { roster_id: 6, team_name: "Bears", seed: 6, from_kind: null, from_m: null },
          t1_p_win: 0.58,
          t2_p_win: 0.42,
          is_mine: true,
        },
      ],
    },
  ],
});
vi.mock("@/lib/league", () => ({
  useLeague: () => ({ league: "a" }),
  useLeagueRow: () => ({ current_week: 15, playoff_week_start: 15, team_phase: teamPhase, playoff_label: "Champion" }),
  useLeagueApi: (route: string, query?: object) =>
    onlyRoutes({
      "season-odds": seasonOdds,
      digest,
      "win-needs": ready(need),
      "what-if?week=0": ready([outcome(5, 6, 0.003), outcome(6, 5, -0.002)]),
      schedule,
      bracket,
    })(leaguePath(route, query)),
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <League />
    </MemoryRouter>,
  );

beforeEach(() => {
  seasonOdds = ready(SEASON_ODDS);
  digest = ready({ odds_change: [{ is_me: true, d_playoffs: -0.305 }] });
  schedule = ready([{ week: 10, opponent: "Rival", my_points: 120, their_points: 118, win_chance: 0.52 }]);
  teamPhase = "regular";
});

describe("League overview page", () => {
  it("answers with the playoff odds and their change, then the key panel and the schedule", () => {
    const { container } = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "44% to make the playoffs" })).toBeInTheDocument();
    expect(screen.getByText(/-30\.5/)).toBeInTheDocument();
    expectPageShape(container, ["What you need", "Who to root for", "Your remaining schedule"]);
  });

  it("explains the odds and the change since the last week's run in the h1 and the sentence under it", () => {
    digest = ready({ odds_change: [{ is_me: true, d_playoffs: 0.05 }] });
    renderPage();
    expect(screen.getByRole("button", { name: "44%" })).toHaveAccessibleDescription(/what drives this/);
    expect(screen.getByText(/pp since the last week/)).toBeInTheDocument();
    expect(screen.getByText(/A bye is/).textContent).toMatch(/A bye is 6\.3%, what drives this and the title 4\.7%, what drives this\./);
    expect(screen.getByRole("button", { name: /\+5\.0.*what drives this/ })).toBeInTheDocument();
  });

  it("keeps a stable h1 until the odds load", () => {
    seasonOdds = { kind: "loading" };
    digest = { kind: "loading" };
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "League" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says why there are no odds under the h1: error, running, no data, no row for me", () => {
    digest = { kind: "loading" };
    const cases: [ApiState<unknown>, RegExp][] = [
      [{ kind: "running", startedAt: new Date(Date.now() - 12_000).toISOString() }, /Working, 1\d s so far/],
      [{ kind: "no_data", message: "No odds yet." }, /No odds yet/],
      [ready([]), /next data refresh/],
      [ready(SEASON_ODDS.map((r) => ({ ...r, is_me: false }))), /no row for your team/],
      [{ kind: "error", error: { message: "boom", code: null } }, /boom/],
    ];
    for (const [state, text] of cases) {
      seasonOdds = state;
      const { unmount } = renderPage();
      expect(screen.getByRole("heading", { level: 1, name: "League" })).toBeInTheDocument();
      expect(screen.getByText(text)).toBeInTheDocument();
      unmount();
    }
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

  it.each([
    ["playing", "4.7% to win the title"],
    ["bye", "4.7% to win the title"],
    ["consolation", "4.7% to win the title"],
    ["eliminated", "You are out of the playoffs"],
    ["champion", "Champion"],
  ])("in my playoffs (%s) answers with %s and shows the bracket instead of the regular-season panels", (phase, h1) => {
    teamPhase = phase;
    const { container } = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: h1 })).toBeInTheDocument();
    expect(screen.queryByText(/since the last week/)).toBeNull();
    expectPageShape(container, ["Playoff bracket"]);
    expect(screen.queryByRole("heading", { name: "What you need" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Your remaining schedule" })).toBeNull();
  });
});
