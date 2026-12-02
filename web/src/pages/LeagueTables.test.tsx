import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import LeagueTablesPage from "./LeagueTables";

const ready = (data: unknown): ApiState<unknown> => ({ kind: "ready", data }) as ApiState<unknown>;
const power = [
  { roster_id: 1, team_name: "Lisan", is_me: true, rank: 1, exp_points_week: 140, exp_wins: 7, p_playoffs: 0.7, p_title: 0.1 },
];
const luck = [
  { roster_id: 1, team_name: "Lisan", is_me: true, weeks: 6, wins: 4, losses: 2, ties: 0, ap_wins: 32, ap_losses: 22, ap_ties: 0 },
];
const asked: string[] = [];
vi.mock("@/lib/league", () => ({
  useLeagueApi: (route: string, query?: object) => {
    const path = leaguePath(route, query);
    asked.push(path);
    return onlyRoutes({
      "power-rankings": ready(power),
      luck: ready(luck.map((r) => ({ ...r, exp_wins: 3.5, luck: 0.5 }))),
    })(path);
  },
}));

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}
const renderAt = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <LeagueTablesPage />
      <Where />
    </MemoryRouter>,
  );

beforeEach(() => {
  asked.length = 0;
});

describe("League tables page", () => {
  it("opens on power rankings under a hidden h1, with no key panel", () => {
    const { container } = renderAt("/league/tables");
    expect(screen.getByRole("heading", { level: 1, name: "League tables" })).toHaveClass("sr-only");
    expectPageShape(container, ["Power rankings"]);
    expect(container.querySelector(".key-panel")).toBeNull();
    expect(screen.getByRole("radio", { name: "Power rankings" })).toBeChecked();
    expect(asked).toEqual(["power-rankings"]); // only the table shown loads
  });

  it("reads the table from ?table= and writes the choice back, dropping it for power rankings", async () => {
    renderAt("/league/tables?league=a&table=luck");
    expect(screen.getByRole("radio", { name: "Luck and all-play" })).toBeChecked();
    expect(screen.getByRole("heading", { level: 2, name: "Luck and all-play" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Power rankings" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\?league=a$/);
    await userEvent.click(screen.getByRole("radio", { name: "Luck and all-play" }));
    expect(screen.getByTestId("where")).toHaveTextContent("?league=a&table=luck");
  });

  it("shows power rankings for an unknown table", () => {
    renderAt("/league/tables?table=nope");
    expect(screen.getByRole("radio", { name: "Power rankings" })).toBeChecked();
  });
});
