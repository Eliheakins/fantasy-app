import { render, screen, within } from "@testing-library/react";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { ApiState } from "@/api/envelope";

let lineupState: ApiState<unknown>;
let oddsState: ApiState<unknown>;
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
      [`win-probability?week=${w}`]: oddsState,
      [`scoreboard?week=${w}`]: loading,
    });
    return onlyRoutes({ ...week(1), ...week(5) })(path);
  },
}));
import TeamLineup from "./TeamLineup";

const show = (entry = "/team/lineup") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <TeamLineup />
    </MemoryRouter>,
  );
const row = { slot: "RB", gsis_id: "a", full_name: "A", position: "RB", projection: 10, p10: 4, p90: 18, starting_now: true };
const twoPlayers: ApiState<unknown> = {
  kind: "ready",
  data: [
    { ...row, recommended: true },
    { ...row, gsis_id: "b", recommended: false },
  ],
};
const numbers = () => screen.getByRole("region", { name: "Your lineup in numbers" });

describe("Lineup page", () => {
  beforeEach(() => {
    requested = [];
    oddsState = { kind: "loading" };
  });
  test("opens on its first section under a visually hidden h1, with the sections in order", () => {
    lineupState = twoPlayers;
    const { container } = show();
    expect(screen.getByRole("heading", { level: 1, name: "Lineup" }).className).toBe("sr-only");
    expectPageShape(container, ["Start", "Bench"]);
    expect(numbers()).toBeInTheDocument();
  });
  test("keeps its simulation status line mounted, and fills it while win chances run", () => {
    lineupState = twoPlayers;
    const { unmount } = show();
    expect(within(numbers()).getByRole("status").textContent).toBe("");
    unmount();
    oddsState = { kind: "running", startedAt: null };
    show();
    expect(within(numbers()).getByRole("status")).toHaveTextContent(/still being simulated/);
  });
  test("says the win chances did not load when the simulation fails", () => {
    lineupState = twoPlayers;
    oddsState = { kind: "error", error: { message: "sim broke", code: null } };
    show();
    expect(within(numbers()).getByRole("alert")).toHaveTextContent("Win chances did not load: sim broke");
  });
  test("loading", () => {
    lineupState = { kind: "loading" };
    show();
    expect(screen.getByText("Loading…")).toBeTruthy();
  });
  test("running", () => {
    lineupState = { kind: "running", startedAt: null };
    show();
    expect(screen.getByText(/^Working/)).toBeTruthy();
  });
  test("no data", () => {
    lineupState = { kind: "no_data", message: "none" };
    show();
    expect(screen.getByText("none")).toBeTruthy();
  });
  test("ok but empty", () => {
    lineupState = { kind: "ready", data: [] };
    show();
    expect(screen.getByText(/No projections/)).toBeTruthy();
  });
  test("the week comes from ?week=, else the first week when the league has no current week", () => {
    lineupState = { kind: "ready", data: [] };
    const { unmount } = show("/team/lineup?week=5");
    expect(requested).toContain("x/lineup?week=5");
    unmount();
    show();
    expect(requested).toContain("x/win-probability?week=1");
  });
});
