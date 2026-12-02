import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, test, vi } from "vitest";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";

const strength = [
  { position: "WR", vor_per_week: 4.2, rank: 2, teams: 12 },
  { position: "QB", vor_per_week: -1.5, rank: 11, teams: 12 },
];
vi.mock("@/lib/league", () => ({
  useLeagueApi: (route: string, query?: object) => onlyRoutes({ strength: { kind: "ready", data: strength } })(leaguePath(route, query)),
}));
vi.mock("@/features/players/PlayersView", async () => ({ PlayersView: (await import("@/test/stubPage")).stubSection("My roster") }));
import Roster from "./Roster";

describe("Roster page", () => {
  test("opens on the strength strip, then the roster, under a hidden h1", () => {
    const { container } = render(
      <MemoryRouter>
        <Roster />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Roster" }).className).toBe("sr-only");
    expectPageShape(container, ["Where your roster is strong or thin", "My roster"]);
  });

  test("the strength strip shows each position's points over a free agent with its league rank, QB first", () => {
    render(
      <MemoryRouter>
        <Roster />
      </MemoryRouter>,
    );
    const strip = screen.getByRole("heading", { level: 2, name: "Where your roster is strong or thin" }).closest("section")!;
    const labels = within(strip)
      .getAllByText(/^(QB|WR)$/)
      .map((e) => e.textContent);
    expect(labels).toEqual(["QB", "WR"]);
    expect(within(strip).getByText("4.2")).toBeInTheDocument();
    expect(within(strip).getByText("-1.5")).toBeInTheDocument();
    expect(within(strip).getByText(/2nd of 12/)).toBeInTheDocument();
  });
});
