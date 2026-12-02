import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { row } from "@/lib/scoreboardFixtures";
import { okReply, stubApi, stubRoutes } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import Scores from "./Scores";
import { renderWithProviders } from "@/test/render";

const ok = (data: unknown) => ({ status: "ok", data, error: null, started_at: null });
const leagues = [
  { league_key: "a", name: "Alpha", roster_id: 1 },
  { league_key: "b", name: "Beta", roster_id: 2 },
];
const final = (a: object, b: object, o: object = {}) => row({ win_prob: null, ...a }, { win_prob: null, ...b }, { status: "Final", ...o });
const scoreboardA = ok([
  final({ team_name: "Seals", points: 120 }, { team_name: "tsd", points: 99.3 }, { matchup_id: 2 }),
  final({ team_name: "Lisan", is_me: true, points: 148.5 }, { team_name: "Flowers", points: 160 }),
]);
const routes: Record<string, object> = {
  "/api/leagues": ok(leagues),
  "/api/leagues/a/scoreboard": scoreboardA,
};
const scoreboardB = ok([
  row(
    { team_name: "Potty", is_me: true, points: 30, projected: 118, win_prob: 0.64 },
    { team_name: "Bears", points: 22, projected: 104, win_prob: 0.36 },
  ),
]);

beforeEach(() => {
  routes["/api/leagues/b/scoreboard"] = scoreboardB;
  routes["/api/leagues"] = ok(leagues);
  routes["/api/leagues/a/scoreboard"] = scoreboardA;
  routes["/api/week-calendar"] = ok({ week: 7, kickoffs: [], waivers: [] });
  stubRoutes(routes);
});

function renderScores() {
  return renderWithProviders(<Scores />, { route: "/scores" });
}

describe("Scores page", () => {
  it("titles the week, then shows the two leagues' boards side by side", async () => {
    const { container } = renderScores();
    expect(await screen.findByRole("heading", { level: 1, name: "Scores, week 7" })).toBeInTheDocument();
    expect(await screen.findByText(/Every matchup in both leagues\. Live points/)).toBeInTheDocument();
    expectPageShape(container, ["Alpha", "Beta"]);
    expect(container.querySelector(".page-pair")).toContainElement(screen.getByRole("heading", { name: "Beta" }));
  });

  it("says every game is final when they all are, and bolds the winner", async () => {
    routes["/api/leagues/b/scoreboard"] = ok([final({ team_name: "Potty", is_me: true, points: 90 }, { team_name: "Bears", points: 80 })]);
    renderScores();
    expect(await screen.findByText("Every game is final. Winners in bold.")).toBeInTheDocument();
    const beta = (await screen.findByRole("heading", { name: "Beta" })).closest("section")!;
    expect(within(beta).getByText("Potty (you)").closest("div.flex")!.className).toContain("font-semibold");
    expect(within(beta).getByText("Bears").closest("div.flex")!.className).toContain("text-muted");
  });

  it("says so when there are no leagues", async () => {
    routes["/api/leagues"] = ok([]);
    renderScores();
    expect(await screen.findByText("No leagues yet. Add one under My leagues.")).toBeInTheDocument();
  });

  it("does not call every game final while a board did not load", async () => {
    routes["/api/leagues/b/scoreboard"] = ok([final({ team_name: "Potty", is_me: true, points: 90 }, { team_name: "Bears", points: 80 })]);
    routes["/api/leagues/a/scoreboard"] = { status: "error", data: null, error: { code: "server", message: "boom" }, started_at: null };
    renderScores();
    expect(await screen.findByText("The scores did not load: boom")).toBeInTheDocument();
    expect(screen.queryByText(/Every game is final/)).not.toBeInTheDocument();
  });

  it("keeps focus on the refresh button while it works, then announces the result", async () => {
    let finish: (r: Response) => void = () => {};
    const calls = stubApi((call) => {
      if (call.method === "POST" && call.url === "/api/live/refresh") return new Promise<Response>((r) => (finish = r));
      const body = routes[call.url];
      return body === undefined ? undefined : { body };
    });
    renderScores();
    const button = screen.getByRole("button", { name: "Refresh scores" });
    const status = button.parentElement!.querySelector('[role="status"]'); // mounted before anything is announced
    expect(status?.textContent).toBe("");
    await userEvent.click(button);
    expect(await screen.findByRole("button", { name: "Refreshing…" })).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveFocus();
    await userEvent.click(button); // a second press while busy sends nothing
    finish(Response.json(okReply({ player_rows: 1 }).body));
    await waitFor(() => expect(status).toHaveTextContent("Scores refreshed."));
    expect(button).toHaveFocus();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("refreshes the live scores on request", async () => {
    const calls = stubApi((call) => {
      if (call.method === "POST" && call.url === "/api/live/refresh") return okReply({ player_rows: 1 });
      const body = routes[call.url.split("?")[0] ?? ""];
      return body === undefined ? undefined : { body };
    });
    renderScores();
    await userEvent.click(screen.getByRole("button", { name: "Refresh scores" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/live/refresh")).toBe(true));
  });
});

describe("league boards", () => {
  it("shows the playoff label as text on my row and nowhere else", async () => {
    routes["/api/leagues/a/scoreboard"] = ok([
      final(
        { team_name: "Lisan", is_me: true, points: 148.5 },
        { team_name: "Flowers", points: 160 },
        { playoff_label: "Round 1 of the playoffs" },
      ),
      final({ team_name: "Seals", points: 120 }, { team_name: "tsd", points: 99.3 }, { matchup_id: 2 }),
    ]);
    renderScores();
    expect(await screen.findAllByText("Round 1 of the playoffs")).toHaveLength(1);
  });

  it("shows the league's playoff label when my team has no matchup this week", async () => {
    routes["/api/leagues"] = ok([{ ...leagues[0], playoff_label: "Bye this round" }, leagues[1]]);
    routes["/api/leagues/a/scoreboard"] = ok([final({ team_name: "Seals", points: 120 }, { team_name: "tsd", points: 99.3 })]);
    renderScores();
    const alpha = (await screen.findByRole("heading", { name: "Alpha" })).closest("section")!;
    expect(await within(alpha).findByText("Bye this round")).toBeInTheDocument();
  });

  it("does not repeat the league's playoff label when my matchup carries one", async () => {
    routes["/api/leagues"] = ok([{ ...leagues[0], playoff_label: "Round 1 of the playoffs" }, leagues[1]]);
    routes["/api/leagues/a/scoreboard"] = ok([
      final(
        { team_name: "Lisan", is_me: true, points: 148.5 },
        { team_name: "Flowers", points: 160 },
        { playoff_label: "Round 1 of the playoffs" },
      ),
    ]);
    renderScores();
    await screen.findAllByRole("listitem");
    expect(screen.getAllByText("Round 1 of the playoffs")).toHaveLength(1);
  });

  it("shows the server's no-data text for a league without a scoreboard, not a loading line", async () => {
    routes["/api/leagues/a/scoreboard"] = {
      status: "error",
      data: null,
      error: { code: "no_data", message: "No scoreboard yet." },
      started_at: null,
    };
    renderScores();
    const alpha = (await screen.findByRole("heading", { name: "Alpha" })).closest("section")!;
    expect(await within(alpha).findByText("No scoreboard yet.")).toBeInTheDocument();
    expect(within(alpha).queryByText("Loading the scores…")).not.toBeInTheDocument();
  });

  it("says so while the server is still working on a league's scoreboard", async () => {
    routes["/api/leagues/a/scoreboard"] = { status: "running", data: null, error: null, started_at: null };
    renderScores();
    const alpha = (await screen.findByRole("heading", { name: "Alpha" })).closest("section")!;
    expect(await within(alpha).findByText("Still working on the scores.")).toBeInTheDocument();
    expect(within(alpha).queryByText("Loading the scores…")).not.toBeInTheDocument();
  });

  it("groups every matchup by league with my matchup first", async () => {
    renderScores();
    const alpha = (await screen.findByRole("heading", { name: "Alpha" })).closest("section")!;
    const games = await within(alpha).findAllByRole("listitem");
    expect(games).toHaveLength(2);
    expect(games[0]).toHaveAccessibleName("Lisan (you) 148.5 points, Flowers 160.0 points, Final");
    expect(games[0]!.className).toContain("mine-row");
    expect(games[1]).toHaveAccessibleName("Seals 120.0 points, tsd 99.3 points, Final");
    expect(await screen.findByRole("heading", { name: "Beta" })).toBeInTheDocument();
  });

  it("a live matchup shows points so far, the projection and the win chance", async () => {
    renderScores();
    const beta = (await screen.findByRole("heading", { name: "Beta" })).closest("section")!;
    const game = await within(beta).findByRole("listitem");
    expect(game).toHaveTextContent("Live");
    expect(game).toHaveTextContent("30.0");
    expect(game).toHaveTextContent("64%");
    expect(game).toHaveTextContent("proj 118.0");
  });
});
