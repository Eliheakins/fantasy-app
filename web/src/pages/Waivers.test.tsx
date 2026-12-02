import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router";
import type { ApiState } from "@/api/envelope";
import { leaguePath, onlyRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { renderWithProviders } from "@/test/render";
import Waivers from "./Waivers";

const add = (name: string, position: string) => ({
  gsis_id: `id-${name}`,
  full_name: name,
  position,
  drop_name: "Bob Low",
  delta_points: 5,
  playoff_delta: 0.02,
  title_delta: 0.004,
  se_title: 0.002,
  trending_adds: null,
});
const injured = (name: string, isMine: boolean) => ({
  gsis_id: `id-${name}`,
  full_name: name,
  position: "RB",
  status: "IR",
  owner: isMine ? "Me" : null,
  is_mine: isMine,
  ir_eligible: true,
  first_week: 14,
  playoff_points: 30,
});

const paths: string[] = [];
const ready = (data: unknown): ApiState<unknown> => ({ kind: "ready", data }) as ApiState<unknown>;
const ADDS = ready([add("Jane Doe", "WR"), add("Rob Back", "RB")]);
vi.mock("@/lib/league", () => ({
  useLeague: () => ({ league: "a", leagues: { kind: "ready", data: [] } }),
  useLeagueRow: () => ({ league_key: "a", league_id: null, playoff_week_start: 15, playoff_weeks: 3 }),
  useLeagueApi: (route: string, query?: object) => {
    const path = leaguePath(route, query);
    paths.push(path);
    return onlyRoutes({
      waivers: ADDS,
      "waivers?horizon=playoffs": ADDS,
      stash: ready({ open_ir_slots: 1, rows: [injured("Hurt Back", false), injured("My Man", true)] }),
    })(path);
  },
}));

function Where() {
  const { search } = useLocation();
  return <p data-testid="where">{search}</p>;
}
const renderAt = (entry: string) =>
  renderWithProviders(
    <>
      <Waivers />
      <Where />
    </>,
    { route: entry },
  );
const where = () => screen.getByTestId("where").textContent ?? "";

beforeEach(() => {
  paths.length = 0;
});

describe("Waivers page", () => {
  it("opens on the adds key panel under a hidden h1, then the stash, with the open IR note", () => {
    const { container } = renderAt("/moves/waivers?league=a");
    expect(screen.getByRole("heading", { level: 1, name: "Waivers" })).toHaveClass("sr-only");
    expectPageShape(container, ["Adds", "Stash for playoffs"]);
    expect(screen.getByRole("region", { name: "Adds" })).toHaveClass("key-panel");
    expect(screen.getByRole("complementary", { name: "Open IR slot" })).toBeInTheDocument();
    expect(paths.some((p) => p.startsWith("streamers"))).toBe(false);
  });

  it("reads ?rank= and ?pos=, and writes the ranking back, dropping it for rest of season", async () => {
    renderAt("/moves/waivers?league=a&rank=playoffs&pos=RB");
    expect(paths).toContain("waivers?horizon=playoffs");
    const adds = screen.getByRole("region", { name: "Adds" });
    expect(within(adds).queryByText("Jane Doe")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Rest of season" }));
    expect(where()).not.toContain("rank");
    await userEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(where()).toBe("?league=a");
  });

  it("reads anything else as rest of season, every position and every stash row", () => {
    renderAt("/moves/waivers?rank=weird&pos=XX&stash=nope");
    expect(screen.getByRole("radio", { name: "Rest of season" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "All 2" })).toBeChecked();
    expect(screen.getAllByText("Jane Doe").length).toBeGreaterThan(0);
  });

  it("keeps the stash filter in ?stash=, removing it for All", async () => {
    renderAt("/moves/waivers?league=a&stash=mine");
    const stash = screen.getByRole("region", { name: "Stash for playoffs" });
    expect(within(stash).queryByText("Hurt Back")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Free agents 1" }));
    expect(where()).toBe("?league=a&stash=fa");
    expect(within(stash).getByText("Hurt Back")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "All 2" }));
    expect(where()).toBe("?league=a");
  });
});
