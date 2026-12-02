import { render, screen } from "@testing-library/react";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { ApiState } from "@/api/envelope";

let lineupState: ApiState<unknown>;
const currentLeague = "x";
let requested: string[] = [];
vi.mock("@/lib/league", () => ({
  useLeague: () => ({ league: currentLeague, leagues: { kind: "loading" } }),
  useLeagueApi: (route: string, query?: object) => {
    const path = leaguePath(route, query);
    requested.push(`${currentLeague}/${path}`);
    const loading: ApiState<unknown> = { kind: "loading" };
    // week 5 from ?week=5, else week 1 (the league list never loads here, so there is no current week)
    const week = (w: number) => ({
      [`lineup?week=${w}`]: lineupState,
      [`win-probability?week=${w}`]: loading,
      [`scoreboard?week=${w}`]: loading,
    });
    return onlyRoutes({ ...week(1), ...week(5), "lineup-grid": lineupState })(path);
  },
}));
import TeamLineup from "./TeamLineup";
import WeeksAhead from "./WeeksAhead";

const show = (ui: React.ReactElement, entry = "/team/lineup") => render(<MemoryRouter initialEntries={[entry]}>{ui}</MemoryRouter>);
const row = { slot: "RB", gsis_id: "a", full_name: "A", position: "RB", projection: 10, p10: 4, p90: 18, starting_now: true };

describe("Lineup page", () => {
  beforeEach(() => {
    requested = [];
  });
  test("opens on its first section under a visually hidden h1, with the sections in order", () => {
    lineupState = {
      kind: "ready",
      data: [
        { ...row, recommended: true },
        { ...row, gsis_id: "b", recommended: false },
      ],
    };
    const { container } = show(<TeamLineup />);
    expect(screen.getByRole("heading", { level: 1, name: "Lineup" }).className).toBe("sr-only");
    expectPageShape(container, ["Start", "Bench"]);
    expect(screen.getByRole("region", { name: "Your lineup in numbers" })).toBeInTheDocument();
  });
  test("loading", () => {
    lineupState = { kind: "loading" };
    show(<TeamLineup />);
    expect(screen.getByText("Loading…")).toBeTruthy();
  });
  test("running", () => {
    lineupState = { kind: "running", startedAt: null };
    show(<TeamLineup />);
    expect(screen.getByText(/^Working/)).toBeTruthy();
  });
  test("no data", () => {
    lineupState = { kind: "no_data", message: "none" };
    show(<TeamLineup />);
    expect(screen.getByText("none")).toBeTruthy();
  });
  test("ok but empty", () => {
    lineupState = { kind: "ready", data: [] };
    show(<TeamLineup />);
    expect(screen.getByText(/No projections/)).toBeTruthy();
  });
  test("the week comes from ?week=, else the first week when the league has no current week", () => {
    lineupState = { kind: "ready", data: [] };
    const { unmount } = show(<TeamLineup />, "/team/lineup?week=5");
    expect(requested).toContain("x/lineup?week=5");
    unmount();
    show(<TeamLineup />);
    expect(requested).toContain("x/win-probability?week=1");
  });
});

describe("Weeks ahead page", () => {
  beforeEach(() => {
    requested = [];
  });
  test("asks for the lineup grid only (no simulation) and shows it in its one section", () => {
    lineupState = { kind: "ready", data: { weeks: [3], playoff_weeks: [], rows: [] } };
    const { container } = show(<WeeksAhead />, "/team/weeks");
    expect(requested).toEqual(["x/lineup-grid"]);
    expect(screen.getByRole("heading", { level: 1, name: "Weeks ahead" }).className).toBe("sr-only");
    expectPageShape(container, ["Weeks ahead"]);
    expect(screen.getByRole("table", { name: /weeks ahead/i })).toBeInTheDocument();
  });
  test("shows the grid's envelope states", () => {
    lineupState = { kind: "no_data", message: "No grid yet." };
    show(<WeeksAhead />, "/team/weeks");
    expect(screen.getByText("No grid yet.")).toBeInTheDocument();
  });
});
