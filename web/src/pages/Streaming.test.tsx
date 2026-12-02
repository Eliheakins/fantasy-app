import { render, screen } from "@testing-library/react";
import { leaguePath, onlyRoutes, ready } from "@/test/fakeApi";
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
    expectPageShape(container, ["Defenses", "Kickers"], { hiddenH1: "Streaming" });
    expect(container.querySelector(".key-panel")).toBeNull();
    expect(container.querySelector(".page-pair")).not.toBeNull();
  });

  it("highlights and marks my unit", () => {
    render(<Streaming />);
    expect(screen.getByRole("rowheader", { name: "Jets (yours)" }).closest("tr")).toHaveClass("mine-row");
    expect(screen.getByRole("rowheader", { name: "Bills" }).closest("tr")).not.toHaveClass("mine-row");
  });
});
