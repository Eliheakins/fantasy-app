import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router";
import { LeagueSwitch } from "./LeagueSwitch";
import { type Reply, okReply, stubApi } from "@/test/fakeApi";
import { renderWithProviders } from "@/test/render";

const TWO = [
  { league_key: "a", name: "Colgate Fantasy Football" },
  { league_key: "b", name: "YinzBurgh" },
];
const TEAMS = [
  { roster_id: 1, team_name: "Mine", is_me: true },
  { roster_id: 2, team_name: "Theirs", is_me: false },
];

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function stub(leagues: Reply | Promise<Reply>) {
  stubApi(({ url }) => (url === "/api/leagues" ? leagues : url.match(/^\/api\/leagues\/[ab]\/teams$/) ? okReply(TEAMS) : undefined));
}

function renderAt(route: string, tone: "band" | "sheet" = "band") {
  renderWithProviders(
    <>
      <LeagueSwitch tone={tone} />
      <Where />
    </>,
    { route, league: true, team: true },
  );
}

beforeEach(() => window.localStorage.clear());

describe("LeagueSwitch", () => {
  it.each(["band", "sheet"] as const)("lists each league by its full name, the selected one checked (%s)", async (tone) => {
    stub(okReply(TWO));
    renderAt("/team/lineup?league=a", tone);

    const group = await screen.findByRole("radiogroup", { name: "League" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Colgate Fantasy Football" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "YinzBurgh" })).toHaveAttribute("aria-checked", "false");
  });

  it("switching keeps the page and sub-tab and clears the viewed team", async () => {
    stub(okReply(TWO));
    renderAt("/moves/waivers?league=a&team=2&week=6");

    await userEvent.click(await screen.findByRole("radio", { name: "YinzBurgh" }));

    await waitFor(() => expect(screen.getByRole("radio", { name: "YinzBurgh" })).toHaveAttribute("aria-checked", "true"));
    const where = new URL(screen.getByTestId("where").textContent ?? "", "http://x");
    expect(where.pathname).toBe("/moves/waivers");
    expect(where.searchParams.has("team")).toBe(false);
    expect(where.searchParams.get("week")).toBe("6");
  });

  it("shows one league as plain text", async () => {
    stub(okReply(TWO.slice(0, 1)));
    renderAt("/team");

    expect(await screen.findByText("Colgate Fantasy Football")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("keeps the switch's space with a placeholder while the leagues load", () => {
    stub(new Promise<Reply>(() => {}));
    renderAt("/team");

    expect(screen.getByText("Loading leagues")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("reads Both leagues on Home", async () => {
    stub(okReply(TWO));
    renderAt("/scores");

    expect(await screen.findByText("Both leagues")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });
});
