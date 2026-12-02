import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import MovesOverview from "./MovesOverview";

const waiver = (name: string, over = {}) => ({
  gsis_id: `id-${name}`,
  full_name: name,
  position: "RB",
  drop_name: "Bernard",
  delta_points: 5,
  playoff_delta: 0.023,
  title_delta: 0.01,
  se_title: 0.002,
  trending_adds: null,
  ...over,
});
const trade = {
  kind: "trade",
  partner: "Rivals",
  give: "A",
  get: "B",
  give_ids: ["a"],
  get_ids: ["b"],
  rank: 1,
  playoff_delta: 0.03,
  title_delta: 0.01,
  se_title: 0.003,
  delta_points: 3,
};

let waivers: ApiState<unknown>;
let digest: ApiState<unknown>;
type Row = {
  league_key: string;
  name: string;
  current_week: number;
  playoff_week_start: number;
  trade_deadline?: number | null;
  team_phase?: string | null;
  playoff_label?: string | null;
};
let leagueRow: Row;
vi.mock("@/lib/league", () => ({
  useLeague: () => ({ league: "a", leagues: { kind: "ready", data: [leagueRow] } }),
  useLeagueRow: () => leagueRow,
  useLeagueApi: (route: string, query?: object) => onlyRoutes({ waivers, digest })(leaguePath(route, query)),
}));

const ready = (data: unknown): ApiState<unknown> => ({ kind: "ready", data }) as ApiState<unknown>;
const failed = { kind: "error", error: { code: "x", message: "boom" } } as ApiState<unknown>;
const digestWith = (trades: unknown[], odds_change: unknown[] = []) =>
  ready({ waivers: [], trades, odds_change, ideas: { is_mine: true } });
const myOdds = (p_title: number) => ({ is_me: true, as_of_week: 15, p_title, p_playoffs: 1 });

const renderAt = (entry = "/moves") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <MovesOverview />
    </MemoryRouter>,
  );
const panel = () => screen.getByRole("region", { name: "Best 5 moves" });

beforeEach(() => {
  leagueRow = { league_key: "a", name: "L", current_week: 9, playoff_week_start: 15 };
  waivers = ready([waiver("Coleman"), waiver("Small", { playoff_delta: 0.001, delta_points: 1, trending_adds: 200000 })]);
  digest = digestWith([trade]);
});

describe("Adds & trades overview page", () => {
  it("answers with the best move and keeps the page rules", () => {
    const { container } = renderAt("/moves?league=a");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Trade A for B");
    expectPageShape(container, ["Best 5 moves"]);
    expect(panel()).toHaveClass("key-panel");
    expect(screen.queryByRole("radiogroup")).toBeNull(); // sub-tabs replace the old All / Free agents / Trades toggle
  });

  it("lists adds and trades in one order, each with its reason line and effects", () => {
    renderAt();
    const items = within(panel()).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Trade A for B");
    expect(items[0]).toHaveTextContent("Trade with Rivals");
    expect(items[1]).toHaveTextContent("Add Coleman, drop Bernard");
    expect(items[1]).toHaveTextContent("Free agent · RB");
    expect(within(items[1]!).getAllByRole("button", { name: /what drives this/ }).length).toBeGreaterThan(0);
  });

  it("shows at most five moves", () => {
    waivers = ready(["A", "B", "C", "D", "E", "F"].map((n) => waiver(n)));
    renderAt();
    expect(within(panel()).getAllByRole("listitem")).toHaveLength(5);
  });

  it("links to every add in Waivers and every trade idea in Trades, with the counts, keeping the league", () => {
    renderAt("/moves?league=a&rank=playoffs");
    expect(screen.getByRole("link", { name: "All 2 adds in Waivers" })).toHaveAttribute("href", "/moves/waivers?league=a");
    expect(screen.getByRole("link", { name: "All 1 trade idea in Trades" })).toHaveAttribute("href", "/moves/trades?league=a");
  });

  it("shows the drop with points net of it, and the trending count as a number", () => {
    renderAt();
    const small = screen.getByText(/Small/).closest("li") as HTMLElement;
    expect(small).toHaveTextContent(/Trending: [\d,]+ adds across Sleeper/);
    expect(small).toHaveTextContent("Bernard");
    expect(small).toHaveTextContent("~0.1"); // under the worth bar reads as noise
  });

  it("says no move is worth it when nothing clears the bar", () => {
    waivers = ready([waiver("Tiny", { playoff_delta: 0.001 })]);
    digest = digestWith([]);
    renderAt();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("No move is worth it this week");
  });

  it("still shows adds when the trade ideas did not load, and says so", () => {
    digest = failed;
    renderAt();
    expect(within(panel()).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText(/Trade ideas did not load/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Add Coleman, drop Bernard");
  });

  it("keeps the best move as the title during a background refetch", () => {
    const { rerender } = renderAt();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Trade A for B");
    waivers = { kind: "loading" };
    digest = { kind: "running", startedAt: null };
    rerender(
      <MemoryRouter>
        <MovesOverview />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Trade A for B");
    expect(screen.queryByText(/Looking for your best move/)).toBeNull();
  });

  it("says the moves did not load when both parts failed", () => {
    waivers = failed;
    digest = failed;
    renderAt();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Moves did not load");
    expect(screen.getByText(/free agent list did not load: boom/)).toBeInTheDocument();
  });
});

describe("Adds & trades overview trade deadline callout", () => {
  it("shows the warning only in deadline week", () => {
    leagueRow = { ...leagueRow, trade_deadline: 9 };
    renderAt();
    expect(screen.getByText("Trades close after week 9.")).toBeInTheDocument();
  });

  it.each([null, 99, 11, 5])("shows nothing when the deadline is %s", (deadline) => {
    leagueRow = { ...leagueRow, trade_deadline: deadline };
    renderAt();
    expect(screen.queryByText(/Trades close after/)).not.toBeInTheDocument();
  });
});

describe("Adds & trades overview in the playoffs", () => {
  beforeEach(() => {
    leagueRow = { ...leagueRow, current_week: 15 };
  });

  it("ranks by title odds and says so", () => {
    waivers = ready([
      waiver("Coleman", { playoff_delta: 0, title_delta: 0.02 }),
      waiver("Small", { playoff_delta: 0.5, title_delta: 0.001 }),
    ]);
    digest = digestWith([], [myOdds(0.3)]);
    renderAt();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Add Coleman, drop Bernard");
    expect(screen.getAllByText("title pts").length).toBeGreaterThan(0);
    expect(screen.getByText(/Ranked by title-odds change/)).toBeInTheDocument();
  });

  it("tells an eliminated team it is out instead of listing zero-value adds", () => {
    leagueRow = { ...leagueRow, team_phase: "eliminated" };
    waivers = ready([waiver("Coleman", { playoff_delta: 0, title_delta: 0 })]);
    renderAt();
    expect(screen.getAllByText(/You are out of the playoffs/).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.queryByRole("link", { name: /in Waivers/ })).toBeNull();
  });

  it("never calls a team out while its phase is unknown, even with zero title odds", () => {
    leagueRow = { ...leagueRow, team_phase: null };
    digest = digestWith([], [myOdds(0)]);
    renderAt();
    expect(screen.queryByText(/You are out of the playoffs/)).not.toBeInTheDocument();
  });

  it("shows the playoff label, not the out message, once the season is over", () => {
    leagueRow = { ...leagueRow, current_week: 18, team_phase: "over", playoff_label: "Eliminated" };
    digest = digestWith([], [myOdds(0)]);
    renderAt();
    expect(screen.queryByText(/You are out of the playoffs/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Eliminated");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });
});
