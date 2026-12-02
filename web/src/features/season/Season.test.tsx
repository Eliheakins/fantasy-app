import { render, screen, within } from "@testing-library/react";
import { leaguePath } from "@/test/fakeApi";
import { MemoryRouter } from "react-router";
import type { ApiState } from "@/api/envelope";
import { OddsByWeek } from "./OddsByWeek";
import { RootFor } from "./RootFor";
import { SeasonHeader } from "./SeasonHeader";
import { WhatYouNeed } from "./WhatYouNeed";

let responder: (path: string) => ApiState<unknown>;
vi.mock("@/lib/league", () => ({
  useLeagueApi: (route: string, query?: object) => responder(leaguePath(route, query)),
  useLeague: () => ({ league: "a" }),
}));

const ready = (data: unknown): ApiState<unknown> => ({ kind: "ready", data });
const odds = [
  { roster_id: 1, team_name: "Lisan", p_playoffs: 0.68, p_bye: 0.18, p_title: 0.1, exp_wins: 7, is_me: true },
  { roster_id: 2, team_name: "Rival", p_playoffs: 0.4, p_bye: 0.1, p_title: 0.05, exp_wins: 7, is_me: false },
];
const weekOf = (run_at: string) => (run_at < "2026-10-27" ? 7 : 8);
const run = (run_at: string, mine: number) => [
  { run_at, roster_id: 1, team_name: "Lisan", p_playoffs: mine, p_title: 0.1, as_of_week: weekOf(run_at) },
  { run_at, roster_id: 2, team_name: "Rival", p_playoffs: 0.4, p_title: 0.1, as_of_week: weekOf(run_at) },
];
const need = [0, 1, 2, 3].map((wins) => ({ n_games: 4, wins, n_runs: 5000, p_condition: 0.25, p_playoffs: 0.3 + 0.2 * wins }));
const o = (winner: number, loser: number, d: number) => ({
  winner_id: winner,
  loser_id: loser,
  winner: `Team ${winner}`,
  loser: `Team ${loser}`,
  involves_me: false,
  p_condition: 0.5,
  n_runs: 9000,
  d_playoffs: d,
  d_title: 0,
});
const events = [
  { kind: "trade", when: "2026-10-25T12:00:00+00:00", run_at: "2026-10-27T06:00:00+00:00", label: "Trade: got Ray Runner; sent nobody" },
  { kind: "injury", when: "2026-10-01T12:00:00+00:00", run_at: null, label: "Quinn Back listed Out" },
];

/** Answers only the listed routes: `data` as ready, `states` as given; any other route fails the test. */
const by =
  (data: Record<string, unknown>, states: Record<string, ApiState<unknown>> = {}) =>
  (p: string): ApiState<unknown> => {
    if (p in states) return states[p]!;
    if (p in data) return ready(data[p]);
    throw new Error(`unlisted route: ${p}`);
  };
const view = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("Season header", () => {
  it("answers with the odds and the change since the last week's run", () => {
    responder = by({ "season-odds": odds, digest: { odds_change: [{ is_me: true, d_playoffs: 0.05 }] } });
    view(<SeasonHeader />);
    expect(screen.getByRole("heading", { level: 1, name: "68% to make the playoffs" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "68%" })).toHaveAccessibleDescription(/what drives this/);
    expect(screen.getByText(/\+5\.0/)).toBeInTheDocument();
    expect(screen.getByText(/pp since the last week/)).toBeInTheDocument();
    expect(screen.getByText(/A bye is/).textContent).toMatch(/A bye is 18%, what drives this and the title 10%, what drives this\./);
    expect(screen.getByRole("button", { name: /\+5\.0.*what drives this/ })).toBeInTheDocument();
  });
  it("keeps a stable h1 until the odds load", () => {
    responder = by({}, { "season-odds": { kind: "loading" }, digest: { kind: "loading" } });
    view(<SeasonHeader />);
    expect(screen.getByRole("heading", { level: 1, name: "League" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("says why there are no odds under the h1: error, running, no data, no row for me", () => {
    const digest = { kind: "loading" } as const;
    const cases: [ApiState<unknown>, RegExp][] = [
      [{ kind: "running", startedAt: new Date(Date.now() - 12_000).toISOString() }, /Working, 1\d s so far/],
      [{ kind: "no_data", message: "No odds yet." }, /No odds yet/],
      [ready([]), /next data refresh/],
      [ready(odds.map((r) => ({ ...r, is_me: false }))), /no row for your team/],
    ];
    for (const [state, text] of cases) {
      responder = by({}, { "season-odds": state, digest });
      const { unmount } = view(<SeasonHeader />);
      expect(screen.getByRole("heading", { level: 1, name: "League" })).toBeInTheDocument();
      expect(screen.getByText(text)).toBeInTheDocument();
      unmount();
    }
    responder = by({}, { "season-odds": { kind: "error", error: { message: "boom", code: null } }, digest });
    view(<SeasonHeader />);
    expect(screen.getByRole("alert")).toHaveTextContent("boom");
  });
});

describe("What you need", () => {
  it("shows odds by wins and the wins that reach good odds", () => {
    responder = by({ "win-needs": need });
    view(<WhatYouNeed />);
    expect(screen.getByText("Win 3 of your next 4 and you are at 90% to make the playoffs.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /70%.*what drives this/ })).toBeInTheDocument();
    expect(screen.getByText(/Win 4 of 4/)).toBeInTheDocument();
    expect(screen.getByText(/never happened/)).toBeInTheDocument();
  });
  it("captions both halves of the key panel the way Section does", () => {
    responder = by({ "win-needs": need, "what-if?week=0": [] });
    view(
      <>
        <WhatYouNeed />
        <RootFor />
      </>,
    );
    expect(screen.getByText(/Playoff odds by wins in your next games/)).toHaveClass("text-[13px]", "leading-[18px]");
    expect(screen.getByText(/This week's other games/)).toHaveClass("text-[13px]", "leading-[18px]");
  });
  it("says so when every win count has too few seasons behind it", () => {
    responder = by({ "win-needs": need.map((n) => ({ ...n, n_runs: 999 })) });
    view(<WhatYouNeed />);
    expect(screen.getByText(/Too few simulated seasons/)).toBeInTheDocument();
  });
  it("shows an error from the API", () => {
    responder = by({}, { "win-needs": { kind: "error", error: { message: "boom", code: null } } });
    view(<WhatYouNeed />);
    expect(screen.getByText(/boom/)).toBeInTheDocument();
  });
  it("says the table comes with the next refresh when it has not been written", () => {
    responder = by({ "win-needs": [] });
    view(<WhatYouNeed />);
    expect(screen.getByText(/comes with the next data refresh/)).toBeInTheDocument();
  });
});

describe("Who to root for", () => {
  it("lists the side to back in each other game, biggest swing first", () => {
    responder = by({ "what-if?week=0": [o(3, 4, 0.01), o(4, 3, -0.01), o(5, 6, -0.07), o(6, 5, 0.05)] });
    view(<RootFor />);
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Root for Team 6 over Team 5");
    expect(items[1]).toHaveTextContent("Root for Team 3 over Team 4");
    expect(within(items[0]!).getByRole("button", { name: /12.*what drives this/ })).toBeInTheDocument();
  });
});

describe("Who to root for, other states", () => {
  it("says no game moves the odds when nothing is usable", () => {
    responder = by({ "what-if?week=0": [] });
    view(<RootFor />);
    expect(screen.getByText(/No other game this week moves your odds/)).toBeInTheDocument();
  });
  it("shows an error from the API", () => {
    responder = by({}, { "what-if?week=0": { kind: "error", error: { message: "boom", code: null } } });
    view(<RootFor />);
    expect(screen.getByText(/boom/)).toBeInTheDocument();
  });
  it("says how many simulated seasons are behind a row", () => {
    responder = by({ "what-if?week=0": [o(5, 6, -0.07), o(6, 5, 0.05)] });
    view(<RootFor />);
    expect(screen.getByText(/from 9,000 simulated seasons/)).toBeInTheDocument();
  });
});

describe("Your playoff odds by week", () => {
  const history = [...run("2026-10-20T06:00:00+00:00", 0.6), ...run("2026-10-27T06:00:00+00:00", 0.7)];
  it("draws one column per week with its value, my events under their week, and a table fallback", () => {
    responder = by({ "season-odds": odds, "odds-history": history, "season-events": events });
    const { container } = view(<OddsByWeek />);
    expect(screen.getByRole("region", { name: "Your playoff odds by week" })).toHaveClass("key-panel");
    expect(screen.getByRole("img", { name: /Your playoff odds at the end of each week/ })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: /Your playoff odds at the end of each week/ });
    expect(
      within(table)
        .getAllByRole("row")
        .map((r) => r.textContent),
    ).toEqual(["WeekPlayoff oddsEvents", "Week 760%–", "Week 870%Trade: got Ray Runner; sent nobody"]);
    expect(container.querySelectorAll("details")).toHaveLength(1);
  });
  it("lists the events under the chart for phones, the list hidden from md up", () => {
    responder = by({ "season-odds": odds, "odds-history": history, "season-events": events });
    view(<OddsByWeek />);
    const list = screen.getByRole("list", { name: "Your season events" });
    expect(list).toHaveClass("md:hidden");
    expect(within(list).getByRole("listitem")).toHaveTextContent("Week 8 Trade: got Ray Runner; sent nobody");
  });
  it("says the events are unavailable on an error, and still draws the odds", () => {
    responder = by(
      { "season-odds": odds, "odds-history": history },
      { "season-events": { kind: "error", error: { message: "boom", code: null } } },
    );
    view(<OddsByWeek />);
    expect(screen.getByText(/season events are unavailable: boom/)).toBeInTheDocument();
    expect(screen.getByRole("table", { name: /Your playoff odds/ })).toBeInTheDocument();
  });
  it("keeps the section and shows loading or errors for odds and history", () => {
    responder = by({ "odds-history": [], "season-events": [] }, { "season-odds": { kind: "loading" } });
    const { unmount } = view(<OddsByWeek />);
    expect(screen.getByRole("heading", { name: "Your playoff odds by week" })).toBeInTheDocument();
    expect(screen.getByText(/Loading/)).toBeInTheDocument();
    unmount();
    responder = by(
      { "season-odds": odds, "season-events": [] },
      { "odds-history": { kind: "error", error: { message: "boom", code: null } } },
    );
    view(<OddsByWeek />);
    expect(screen.getByText(/boom/)).toBeInTheDocument();
  });
  it("waits for the first saved run", () => {
    responder = by({ "season-odds": odds, "odds-history": [], "season-events": [] });
    view(<OddsByWeek />);
    expect(screen.getByText(/appear after the first saved simulation run/)).toBeInTheDocument();
  });
  it("says the odds have no row for me instead of waiting for a run", () => {
    responder = by({ "season-odds": odds.map((r) => ({ ...r, is_me: false })), "odds-history": history, "season-events": [] });
    view(<OddsByWeek />);
    expect(screen.getByText(/no row for your team/)).toBeInTheDocument();
    expect(screen.queryByText(/first saved simulation run/)).toBeNull();
  });
});
