import { type RenderResult, render as rtlRender, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { lineupHeadline } from "./Headline";
import { LineupView } from "./LineupView";
import type { ApiState } from "@/api/envelope";
import { ready } from "@/test/fakeApi";
import type { LineupRow, WinProbability } from "./logic";

const NO_ODDS: ApiState<WinProbability> = { kind: "loading" };

/** Player names link to Explore, which needs a router. */
const render = (ui: ReactElement): RenderResult => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

const row = (id: string, o: Partial<LineupRow> = {}): LineupRow => ({
  slot: "RB",
  gsis_id: id,
  full_name: `Player ${id}`,
  position: "RB",
  projection: 10,
  p10: 4,
  p90: 18,
  starting_now: true,
  recommended: true,
  injury: "Q",
  injury_note: "Questionable",
  locked: false,
  actual: 0,
  game: "Sun",
  change: "",
  ...o,
});
const cmp = (option: string) => ({ option, win_prob: 0.5, expected_points: 100, floor: 80, median: 100, ceiling: 120 });
const option = (name: string, o: Partial<WinProbability["options"][number]> = {}) =>
  ({
    option: name,
    win_prob: 0.5,
    expected_points: 131.2,
    floor: 90,
    median: 120,
    ceiling: 150,
    opp_floor: 85,
    opp_median: 115,
    opp_ceiling: 145,
    slot_calls: [],
    ...o,
  }) as WinProbability["options"][number];
const odds: WinProbability = {
  playoff_label: null,
  script: "You are a slight favourite",
  swap: { differs: false, players_in: [], players_out: [], text: null },
  comparison: [cmp("Expected points"), cmp("Win probability")],
  options: [option("win_prob")],
  lineups: {},
  summaries: { win_probability: { objective: "win_probability", shown_points: 10, sleeper_points: 10, gap: 0, win_prob: 0.5 } },
};

const differing: WinProbability = {
  ...odds,
  comparison: [cmp("Expected points"), cmp("Win probability"), { ...cmp("Max ceiling"), floor: 70, ceiling: 140 }],
};

const calls = [
  { slot: "FLEX", starter: "cook", alternative: "bern", share: 0.64 },
  { slot: "QB", starter: "qb", alternative: null, share: null },
  { slot: "RB", starter: "rb1", alternative: "bench", share: 0.9 },
];
const withCalls: WinProbability = { ...differing, options: [option("win_prob", { slot_calls: calls })] };
const cookRows = [
  row("cook", { full_name: "James Cook", slot: "FLEX", change: "Start", swap_in: "Ray Bernard" }),
  row("bern", { full_name: "Ray Bernard", recommended: false }),
  row("qb", { full_name: "Qb One", slot: "QB" }),
  row("rb1", { full_name: "Rb One" }),
];
const side = (points: number, is_me: boolean) => ({ points, is_me }) as never;
const finalBoard = [{ week: 3, matchup_id: 1, status: "Final", a: side(107.5, false), b: side(127.9, true) }] as never;
const stats = () => screen.getByRole("region", { name: "Your lineup in numbers" });

describe("My team headline", () => {
  test("the title names who to start, and the answer uses the team total with K and DEF", () => {
    const h = lineupHeadline(cookRows, withCalls, 3, null);
    expect(h.title).toBe("Start James Cook at Flex");
    render(<p>{h.answer}</p>);
    expect(screen.getByText("131.2 points")).toBeTruthy();
  });
  test("a finished week states the result", () => {
    const h = lineupHeadline(cookRows, withCalls, 3, finalBoard);
    expect(h.title).toBe("Week 3 is over: won 127.9 to 107.5");
    expect(h.answer).toBe("Every game is final, so there is nothing left to set.");
  });
  test("an empty lineup says there are no projections", () => {
    expect(lineupHeadline([], null, 3, null).answer).toMatch(/No projections for week 3/);
  });
});

describe("LineupView answer and evidence", () => {
  test("close calls get rows with a confidence word; clear slots are listed plainly, with no disclosure", () => {
    const { container } = render(<LineupView base={cookRows} odds={ready(withCalls)} week={3} />);
    expect(screen.getByText("Flex: James Cook over Ray Bernard, better in 64% of simulations")).toBeTruthy();
    expect(screen.getByRole("button", { name: /lean.*what drives this/ })).toBeTruthy();
    expect(screen.getByText("2 slots are clear")).toBeTruthy();
    expect(screen.getByText(/Rb One over/)).toBeVisible();
    expect(container.querySelector("details")).toBeNull();
  });
  test("a late-scratch fallback is listed for the flagged starter", () => {
    render(<LineupView base={cookRows} odds={ready(withCalls)} week={3} />);
    expect(screen.getByText("If James Cook is out: start Ray Bernard")).toBeTruthy();
  });
  test("win probability is the starting pick, even as the underdog; the four-way switch sits open under Other ways to pick", () => {
    const underdog = { ...withCalls, script: "Underdog (40% to win): variance helps" };
    render(<LineupView base={cookRows} odds={ready(underdog)} week={3} />);
    expect(screen.getByRole("radio", { name: "Win probability" })).toBeChecked();
    expect(screen.getByRole("region", { name: "Other ways to pick" })).toContainElement(screen.getByRole("radiogroup"));
  });
  test("no close slot, a slot with nobody eligible, and no section without calls or fallbacks", () => {
    const clearOnly = { ...differing, options: [option("win_prob", { slot_calls: calls.slice(1) })] };
    const plain = [row("qb", { slot: "QB" }), row("rb1")];
    const { unmount } = render(<LineupView base={plain} odds={ready(clearOnly)} week={3} />);
    expect(screen.getByText("No slot is close.")).toBeTruthy();
    expect(screen.getByText("2 slots are clear")).toBeTruthy();
    expect(screen.getByText(/nobody eligible on the bench/)).toBeTruthy();
    unmount();
    render(<LineupView base={plain} odds={ready(differing)} week={3} />);
    expect(screen.queryByRole("heading", { name: "Close calls" })).toBeNull();
  });
  test("the key numbers: your lineup, Sleeper's, the difference and the chance to win; no team ranges, no key panel", () => {
    const { container } = render(<LineupView base={cookRows} odds={ready(withCalls)} week={3} />);
    const strip = stats();
    expect(within(strip).getByText("Your lineup").nextElementSibling).toHaveTextContent("10.0");
    expect(within(strip).getByText("Sleeper's lineup").nextElementSibling).toHaveTextContent("10.0");
    expect(within(strip).getByText("Difference").nextElementSibling).toHaveTextContent("Same");
    expect(within(strip).getByText("Chance to win")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /^Your team:/ })).toBeNull();
    expect(container.querySelector(".key-panel")).toBeNull();
  });
  test("the numbers show the playoff label only when there is one", () => {
    const { unmount } = render(
      <LineupView base={cookRows} odds={ready({ ...withCalls, playoff_label: "Round 2 of the playoffs" })} week={3} />,
    );
    expect(within(stats()).getByText("Round 2 of the playoffs")).toBeInTheDocument();
    unmount();
    render(<LineupView base={cookRows} odds={ready(withCalls)} week={3} />);
    expect(screen.queryByText(/of the playoffs/)).toBeNull();
  });
  test("Start and Bench sit side by side", () => {
    const { container } = render(<LineupView base={cookRows} odds={ready(withCalls)} week={3} />);
    const pair = container.querySelector(".page-pair")!;
    expect(pair).toContainElement(screen.getByRole("heading", { name: "Start" }));
    expect(pair).toContainElement(screen.getByRole("heading", { name: "Bench" }));
  });
  test("locked starters are not counted as clear slots", () => {
    const locked = cookRows.map((r) => (r.gsis_id === "rb1" ? { ...r, locked: true } : r));
    render(<LineupView base={locked} odds={ready(withCalls)} week={3} />);
    expect(screen.getByText("1 slot is clear")).toBeTruthy();
  });
  test("a finished week drops the close calls, the chance to win and the other ways to pick", () => {
    const allLocked = cookRows.map((r) => ({ ...r, locked: true }));
    render(<LineupView base={allLocked} odds={ready(withCalls)} week={3} board={finalBoard} />);
    expect(screen.queryByText(/slots? (is|are) clear/)).toBeNull();
    expect(within(stats()).queryByText("Chance to win")).toBeNull();
    expect(within(stats()).getByText("Your lineup")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Other ways to pick" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: /Range/ })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Status" })).toBeNull();
    expect(screen.getAllByRole("columnheader", { name: "Points" }).length).toBeGreaterThan(0);
  });
  test("a manual pick stays when the matchup label changes", async () => {
    const underdog = { ...withCalls, script: "Underdog (40% to win): variance helps" };
    const { rerender } = render(<LineupView base={cookRows} odds={ready(underdog)} week={3} />);
    await userEvent.click(screen.getByRole("radio", { name: "Max floor" }));
    expect(screen.getByRole("radio", { name: "Max floor" })).toBeChecked();
    rerender(
      <MemoryRouter>
        <LineupView base={cookRows} odds={ready({ ...withCalls, script: "Favorite (70% to win): protect the floor" })} week={3} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("radio", { name: "Max floor" })).toBeChecked();
    rerender(
      <MemoryRouter>
        <LineupView base={cookRows} odds={ready({ ...withCalls, script: "Even matchup (50% to win)" })} week={3} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("radio", { name: "Max floor" })).toBeChecked();
  });
});

describe("LineupView", () => {
  test("shows empty message with no rows", () => {
    render(<LineupView base={[]} odds={NO_ODDS} week={3} />);
    expect(screen.getByText(/No projections for week 3/)).toBeTruthy();
  });
  test("ok state without simulation shows tables and caveat but no objective switch", () => {
    render(<LineupView base={[row("a"), row("b", { recommended: false, locked: true })]} odds={NO_ODDS} week={0} />);
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.getByRole("heading", { name: "Bench" })).toBeTruthy();
    expect(screen.getAllByText("Locked").length).toBeGreaterThan(0);
    const injury = screen.getAllByText("Questionable");
    expect(injury.length).toBeGreaterThan(0);
    expect(injury[0]!.className).toContain("text-warning");
    expect(injury[0]!.className).not.toContain("border");
  });
  test("a table with no ranges drops the range column", () => {
    render(<LineupView base={[row("a", { p10: 10, p90: 10, locked: true })]} odds={NO_ODDS} week={0} />);
    expect(screen.queryByRole("columnheader", { name: /Range/ })).toBeNull();
  });
  test("one distinct lineup hides the switch and the table", () => {
    render(<LineupView base={[row("a")]} odds={ready(odds)} week={0} />);
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.getByText(/Every way of choosing picks this lineup/)).toBeTruthy();
    expect(screen.getByText(/No lineup change is recommended/)).toBeTruthy();
  });
  test("ok state with simulation shows switch, no-swap line and collapsed note", () => {
    render(<LineupView base={[row("a")]} odds={ready(differing)} week={0} />);
    expect(screen.getByRole("radiogroup")).toBeTruthy();
    expect(screen.getByText(/No lineup change is recommended/)).toBeTruthy();
    expect(screen.getByText(/share one row/)).toBeTruthy();
    expect(screen.getByText(/You are a slight favourite/)).toBeTruthy();
  });
  test("choosing an objective swaps in that objective's lineup", async () => {
    const withLineups: WinProbability = {
      ...differing,
      lineups: { max_ceiling: [row("z", { full_name: "Boom Player" })] },
    };
    render(<LineupView base={[row("a")]} odds={ready(withLineups)} week={0} />);
    expect(screen.queryByText("Boom Player")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Max ceiling" }));
    expect(screen.getAllByText("Boom Player").length).toBeGreaterThan(0);
    expect(screen.queryByText("Player a")).toBeNull();
  });
});
