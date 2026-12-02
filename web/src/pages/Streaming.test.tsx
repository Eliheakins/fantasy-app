import { render, screen } from "@testing-library/react";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import Streaming from "./Streaming";

const unit = (name: string, isMine: boolean) => ({
  unit: "DEF",
  name,
  team: "NYJ",
  is_mine: isMine,
  this_week: 8,
  next_three: 20,
  playoff_points: 24,
});
const ready = (data: unknown): ApiState<unknown> => ({ kind: "ready", data }) as ApiState<unknown>;
vi.mock("@/lib/league", () => ({
  useLeagueApi: (route: string, query?: object) =>
    onlyRoutes({
      "streamers?kind=DEF": ready([unit("Jets", true), unit("Bills", false)]),
      "streamers?kind=K": ready([unit("Tucker", false)]),
    })(leaguePath(route, query)),
}));

describe("Streaming page", () => {
  it("pairs defenses and kickers under a hidden h1, with no key panel", () => {
    const { container } = render(<Streaming />);
    expect(screen.getByRole("heading", { level: 1, name: "Streaming" })).toHaveClass("sr-only");
    expectPageShape(container, ["Defenses", "Kickers"]);
    expect(container.querySelector(".key-panel")).toBeNull();
    expect(container.querySelector(".page-pair")).not.toBeNull();
  });

  it("highlights and marks my unit", () => {
    render(<Streaming />);
    expect(screen.getByRole("rowheader", { name: "Jets (yours)" }).closest("tr")).toHaveClass("mine-row");
    expect(screen.getByRole("rowheader", { name: "Bills" }).closest("tr")).not.toHaveClass("mine-row");
  });
});
