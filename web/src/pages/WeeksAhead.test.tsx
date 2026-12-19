import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { TeamContext } from "@/lib/teamContext";

let gridState: ApiState<unknown>;
let requested: string[] = [];
let teamPhase = "regular";
vi.mock("@/lib/league", () => ({
  useLeagueRow: () => ({ current_week: 15, playoff_week_start: 15, team_phase: teamPhase, playoff_label: null }),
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
    teamPhase = "regular";
  });

  test("asks for the lineup grid only (no simulation) and shows it in its one section under a hidden h1", () => {
    gridState = { kind: "ready", data: { weeks: [3], playoff_weeks: [], rows: [] } };
    const { container } = show();
    expect(new Set(requested)).toEqual(new Set(["lineup-grid"]));
    expectPageShape(container, ["Weeks ahead"], { hiddenH1: "Weeks ahead" });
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

  test("marks my playoff bye week and offers no lineup fixes for it", () => {
    teamPhase = "bye";
    const row = (week: number) => ({ week, slot: "TE", full_name: "Hunter Henry", points: 9, flag: "weak" });
    gridState = { kind: "ready", data: { weeks: [15, 16], playoff_weeks: [15, 16], rows: [row(15), row(16)] } };
    show();
    expect(screen.getByRole("columnheader", { name: /Week 15.*bye this round/ })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Find a TE/ })).toHaveLength(1); // week 16 only
  });

  test("once I am eliminated says so instead of the grid", () => {
    teamPhase = "eliminated";
    gridState = { kind: "ready", data: { weeks: [15], playoff_weeks: [15], rows: [] } };
    show();
    expect(screen.getByText("You are out of the playoffs")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  test("viewing another team ignores my bye and my elimination: the week alone says playoffs", () => {
    teamPhase = "eliminated";
    const row = (week: number) => ({ week, slot: "TE", full_name: "Sam LaPorta", points: 9, flag: null });
    gridState = { kind: "ready", data: { weeks: [15], playoff_weeks: [15], rows: [row(15)] } };
    const viewing = { team: 6, league: "x", teams: [], viewed: null, setTeam: () => {}, notice: null, dismissNotice: () => {} };
    render(
      <TeamContext.Provider value={viewing}>
        <MemoryRouter initialEntries={["/team/weeks"]}>
          <WeeksAhead />
        </MemoryRouter>
      </TeamContext.Provider>,
    );
    expect(screen.queryByText("You are out of the playoffs")).toBeNull();
    expect(screen.getByText("Sam LaPorta")).toBeInTheDocument();
  });
});
