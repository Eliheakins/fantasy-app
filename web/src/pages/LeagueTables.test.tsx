import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { leaguePath, onlyRoutes, ready } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import LeagueTablesPage from "./LeagueTables";
import { Where } from "@/test/stubPage";

const power = [
  { roster_id: 1, team_name: "Lisan", is_me: true, rank: 1, exp_points_week: 140, exp_wins: 7, p_playoffs: 0.7, p_title: 0.1 },
];
const luck = [
  { roster_id: 1, team_name: "Lisan", is_me: true, weeks: 6, wins: 4, losses: 2, ties: 0, ap_wins: 32, ap_losses: 22, ap_ties: 0 },
];
const asked: string[] = [];
let teamPhase: string;
vi.mock("@/lib/league", () => ({
  useLeagueRow: () => ({ current_week: 15, playoff_week_start: 15, team_phase: teamPhase }),
  useLeagueApi: (route: string, query?: object) => {
    const path = leaguePath(route, query);
    asked.push(path);
    return onlyRoutes({
      "power-rankings": ready(power),
      luck: ready(luck.map((r) => ({ ...r, exp_wins: 3.5, luck: 0.5 }))),
    })(path);
  },
}));

const renderAt = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <LeagueTablesPage />
      <Where />
    </MemoryRouter>,
  );

beforeEach(() => {
  asked.length = 0;
  teamPhase = "regular";
});

describe("League tables page", () => {
  it("opens on power rankings under a hidden h1, with no key panel", () => {
    const { container } = renderAt("/league/tables");
    expectPageShape(container, ["Power rankings"], { hiddenH1: "League tables" });
    expect(container.querySelector(".key-panel")).toBeNull();
    expect(screen.getByRole("radio", { name: "Power rankings" })).toBeChecked();
    expect(asked).toEqual(["power-rankings"]); // only the table shown loads
  });

  it("reads the table from ?table= and writes the choice back, dropping it for power rankings", async () => {
    renderAt("/league/tables?league=a&table=luck");
    expect(screen.getByRole("radio", { name: "Luck and all-play" })).toBeChecked();
    expect(screen.getByRole("heading", { level: 2, name: "Luck and all-play" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Power rankings" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/\?league=a$/);
    await userEvent.click(screen.getByRole("radio", { name: "Luck and all-play" }));
    expect(screen.getByTestId("where")).toHaveTextContent("?league=a&table=luck");
  });

  it("shows power rankings for an unknown table", () => {
    renderAt("/league/tables?table=nope");
    expect(screen.getByRole("radio", { name: "Power rankings" })).toBeChecked();
  });

  it("in my playoffs drops the regular-season tables, and a link to one shows power rankings", () => {
    teamPhase = "playing";
    renderAt("/league/tables?table=whatif");
    expect(screen.getByRole("radio", { name: "Power rankings" })).toBeChecked();
    expect(screen.queryByRole("radio", { name: "What if" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Schedule strength" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Luck and all-play" })).toBeInTheDocument();
  });
});
