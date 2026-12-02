import { render, screen, within } from "@testing-library/react";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { StrengthSection, StrengthStrip } from "./StrengthSection";

let strength: ApiState<unknown>;
vi.mock("@/lib/league", () => ({
  useLeagueApi: (route: string, query?: object) => onlyRoutes({ strength })(leaguePath(route, query)),
}));
vi.mock("@/lib/teamContext", () => ({ useTeam: () => ({ viewed: null }) }));

const row = (position: string, vor_per_week: number, rank: number) => ({ position, vor_per_week, rank, teams: 12 });
const ready = (data: unknown): ApiState<unknown> => ({ kind: "ready", data }) as ApiState<unknown>;

describe("strength by position", () => {
  it("is a three-column table, QB first, full width under its heading", () => {
    strength = ready([row("WR", 2, 3), row("QB", 4.05, 1)]);
    render(<StrengthSection />);
    const table = screen.getByRole("table", { name: "Strength by position" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((h) => h.textContent),
    ).toEqual(["Position", "Points a week over a free agent", "League rank"]);
    expect(
      within(table)
        .getAllByRole("rowheader")
        .map((h) => h.textContent),
    ).toEqual(["QB", "WR"]);
    expect(within(table).getByText("1st of 12")).toBeInTheDocument();
    expect(table.closest("[class*='max-w']")).toBeNull();
  });

  it("says there is no data instead of an empty table or strip", () => {
    strength = ready([]);
    const { unmount } = render(<StrengthSection />);
    expect(screen.getByText(/No position strength yet/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    unmount();
    const { container } = render(<StrengthStrip />);
    expect(screen.getByText(/No position strength yet/)).toBeInTheDocument();
    expect(container.querySelector("dl")).toBeNull();
  });
});
