import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";

let gridState: ApiState<unknown>;
let requested: string[] = [];
vi.mock("@/lib/league", () => ({
  useLeague: () => ({ league: "x", leagues: { kind: "loading" } }),
  useLeagueApi: (route: string, query?: object) => {
    const path = leaguePath(route, query);
    requested.push(path);
    return onlyRoutes({ "lineup-grid": gridState })(path);
  },
}));
import WeeksAhead from "./WeeksAhead";

const show = () =>
  render(
    <MemoryRouter initialEntries={["/team/weeks"]}>
      <WeeksAhead />
    </MemoryRouter>,
  );

describe("Weeks ahead page", () => {
  beforeEach(() => {
    requested = [];
  });

  test("asks for the lineup grid only (no simulation) and shows it in its one section under a hidden h1", () => {
    gridState = { kind: "ready", data: { weeks: [3], playoff_weeks: [], rows: [] } };
    const { container } = show();
    expect(new Set(requested)).toEqual(new Set(["lineup-grid"]));
    expect(screen.getByRole("heading", { level: 1, name: "Weeks ahead" }).className).toBe("sr-only");
    expectPageShape(container, ["Weeks ahead"]);
    expect(screen.getByRole("table", { name: /weeks ahead/i })).toBeInTheDocument();
  });

  test("keeps the page shape and says the grid is being worked out while it runs", () => {
    gridState = { kind: "running", startedAt: null };
    const { container } = show();
    expectPageShape(container, ["Weeks ahead"]);
    expect(screen.getByText(/^Working/)).toBeInTheDocument();
  });

  test("shows the server's no-data text", () => {
    gridState = { kind: "no_data", message: "No grid yet." };
    const { container } = show();
    expectPageShape(container, ["Weeks ahead"]);
    expect(screen.getByText("No grid yet.")).toBeInTheDocument();
  });
});
