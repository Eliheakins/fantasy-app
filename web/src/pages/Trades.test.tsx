import { screen, within } from "@testing-library/react";
import type { ApiState } from "@/api/envelope";
import { leaguePath, okReply, onlyRoutes, stubApi } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { renderWithProviders } from "@/test/render";
import Trades from "./Trades";

const idea = {
  kind: "trade",
  partner: "Rivals",
  give: "A (RB)",
  get: "B (WR)",
  give_ids: ["a"],
  get_ids: ["b"],
  rank: 1,
  playoff_delta: 0.03,
  title_delta: 0.01,
  se_title: 0.003,
  delta_points: 3,
};
const asset = (id: string, name: string) => ({
  gsis_id: id,
  full_name: name,
  position: "RB",
  ros_points: 100,
  label: `${name} (RB, 100 pts)`,
});
const ready = (data: unknown): ApiState<unknown> => ({ kind: "ready", data }) as ApiState<unknown>;

vi.mock("@/lib/league", () => ({
  useLeague: () => ({ league: "a", leagues: { kind: "ready", data: [] } }),
  useLeagueApi: (route: string, query?: object) =>
    onlyRoutes({
      digest: ready({ waivers: [], trades: [idea, { ...idea, kind: "waiver", partner: null }], odds_change: [], ideas: { is_mine: true } }),
      strength: ready([{ position: "RB", vor_per_week: 3, rank: 2, teams: 10 }]),
    })(leaguePath(route, query)),
}));

beforeEach(() => {
  stubApi(({ url }) =>
    url === "/api/leagues/a/trade-partners"
      ? okReply([{ roster_id: 2, team_name: "Rivals" }])
      : url === "/api/leagues/a/trade-assets"
        ? okReply([asset("m1", "Mine")])
        : url === "/api/leagues/a/trade-assets?roster_id=2"
          ? okReply([asset("t1", "Theirs")])
          : undefined,
  );
});

describe("Trades page", () => {
  it("opens on the trade builder key panel under a hidden h1, then the trade ideas", async () => {
    const { container } = renderWithProviders(<Trades />, { route: "/moves/trades" });
    expect(await screen.findByRole("region", { name: "Build a trade" })).toHaveClass("key-panel");
    expect(screen.getByRole("heading", { level: 1, name: "Trades" })).toHaveClass("sr-only");
    expectPageShape(container, ["Build a trade", "Trade ideas"]);
    expect(await screen.findByRole("checkbox", { name: /Theirs/ })).toBeInTheDocument();
  });

  it("lists the saved trade ideas, not the saved waiver ideas, and offers a new search", async () => {
    renderWithProviders(<Trades />, { route: "/moves/trades" });
    const ideas = await screen.findByRole("region", { name: "Trade ideas" });
    expect(ideas).toHaveTextContent("Rivals");
    expect(within(ideas).getAllByRole("rowheader")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Find new trades" })).toBeInTheDocument();
  });
});
