import userEvent from "@testing-library/user-event";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { row } from "@/lib/scoreboardFixtures";
import { stubApi } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { renderWithProviders } from "@/test/render";
import Home from "./Home";
import { SEASON_ODDS } from "@/test/seasonOdds";

const ok = (data: unknown) => ({ status: "ok", data, error: null, started_at: null });
const fail = (code: string, message: string) => ({ status: "error", data: null, error: { code, message }, started_at: null });
const leagues = [
  { league_key: "a", name: "Alpha", roster_id: 1, team_name: "Lisan", wins: 4, losses: 5, record: "4-5", points_for: 1272.9 },
  { league_key: "b", name: "Beta", roster_id: 2, team_name: "Potty", wins: 5, losses: 4, record: "5-4", points_for: 977.4 },
];
const idea = { kind: "waiver", get: "Coleman", give: "Bernard", rank: 1, playoff_delta: 0.023, delta_points: 3.1 };
const calendar = {
  week: 9,
  kickoffs: [
    { team: "A", kickoff: "2026-11-08T13:00:00-05:00" },
    { team: "B", kickoff: "2026-11-08T13:00:00-05:00" },
  ],
  waivers: [
    { league_key: "a", name: "Alpha", day_of_week: 2, daily: false },
    { league_key: "b", name: "Beta", day_of_week: 2, daily: false },
  ],
};
const current = {
  league_id: "L1",
  week: 9,
  roster_id: 1,
  my_team: "Mine",
  opp_team: "Theirs",
  win_prob: 0.62,
  my_points: 18,
  opp_points: 20,
  my_projected: 110,
  opp_projected: 100,
  my_left: 3,
  opp_left: 4,
  points_needed: 82,
};
const status = (active: boolean) =>
  ok({
    live_refresh: { enabled: true, active, last_ok_at: null, last_error: null, interval_minutes: 10 },
    freshness: [],
    refresh_runs: [],
  });

let routes: Record<string, object>;
let live: boolean;
let broken: boolean;
let urls: string[] = [];
const count = (needle: string) => urls.filter((u) => u.includes(needle)).length;

beforeEach(() => {
  urls = [];
  live = false;
  broken = false;
  routes = {
    "/api/leagues": ok(leagues),
    "/api/week-calendar": ok(calendar),
    "/api/leagues/a/actions?stored_adds=true": ok([]),
    "/api/leagues/b/actions?stored_adds=true": ok([{ kind: "Lineup", text: "Start A over B (+4.1 points)", delta_points: 4.1 }]),
    "/api/leagues/a/digest": ok({ waivers: [idea], ideas: {} }),
    "/api/leagues/b/digest": ok({ waivers: [], ideas: {} }),
    "/api/leagues/a/holes": ok([]),
    "/api/leagues/b/holes": ok([]),
    "/api/leagues/a/scoreboard": ok([
      row({ team_name: "Lisan", is_me: true, points: 119.8 }, { team_name: "Seals", points: 188.1 }, { status: "Final" }),
    ]),
    "/api/leagues/b/scoreboard": ok([]),
    "/api/leagues/a/season-odds": ok(SEASON_ODDS),
    "/api/leagues/b/season-odds": ok([{ is_me: true, p_playoffs: 0.92, p_bye: 0.048, p_title: 0.086, exp_wins: 7.7 }]),
    "/api/leagues/a/game-day": ok({ week: 9, as_of: "2026-11-08T17:20:00Z", current, history: [] }),
    "/api/leagues/b/game-day": ok({ week: null, as_of: null, current: null, history: [] }),
  };
  window.localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-04T15:00:00Z")); // Wednesday morning in New York
  stubApi(({ url }) => {
    urls.push(url);
    if (url === "/api/status") return { body: status(live) };
    if (broken && url === "/api/leagues/a/game-day") return new Response("nope", { status: 500 });
    const body = routes[url];
    return body === undefined ? undefined : { body };
  });
});
afterEach(() => {
  vi.useRealTimers();
});

const renderHome = () => renderWithProviders(<Home />, { route: "/", league: true });
const summary = (name: string) => screen.getByRole("heading", { level: 2, name }).closest("article")!;
const todoRows = () => within(screen.getByRole("heading", { name: "To do, both leagues" }).closest("section")!).getAllByRole("listitem");

describe("Home page", () => {
  it("opens on the question, then both leagues in the key panel, the to-dos and the week", async () => {
    const { container } = renderHome();
    await screen.findByText("Add Coleman, drop Bernard");
    expect(screen.getByRole("heading", { level: 1, name: "What should I do this week?" })).toBeInTheDocument();
    expectPageShape(container, ["Alpha", "Beta", "To do, both leagues", "The week"]);
    expect(screen.getByRole("region", { name: "Your leagues" }).className).toContain("key-panel");
  });

  it("sums up each league: team and record, the final score and opponent, the season odds and a way in", async () => {
    renderHome();
    const alpha = await waitFor(() => {
      const a = summary("Alpha");
      expect(within(a).getByText("44%")).toBeInTheDocument();
      expect(within(a).getByText("119.8–188.1")).toBeInTheDocument();
      return a;
    });
    expect(within(alpha).getByText("Lisan · 4-5 · 1272.9 points for")).toBeInTheDocument();
    expect(within(alpha).getByText("Final")).toBeInTheDocument();
    expect(within(alpha).getByText(/Lost/)).toBeInTheDocument();
    expect(within(alpha).getByText("vs Seals")).toBeInTheDocument();
    expect(within(alpha).getByText("6.3%")).toBeInTheDocument();
    expect(within(alpha).getByText("6.5")).toBeInTheDocument();
    const open = within(alpha).getByRole("link", { name: "Open Alpha" });
    expect(open).toHaveAttribute("href", "/team?league=a");
    expect(open.className).toContain("min-h-[44px]");
    const beta = summary("Beta");
    expect(await within(beta).findByText("92%")).toBeInTheDocument();
    expect(within(beta).getByText("No matchup this week.")).toBeInTheDocument();
  });

  it.each([
    ["did not load", fail("server", "boom"), "The score did not load: boom", "alert"],
    ["is running", { status: "running", data: null, error: null, started_at: null }, "Still working on the score.", "status"],
    ["has no data", fail("no_data", "No scoreboard yet."), "No scoreboard yet.", null],
  ])("says so in the summary when the scoreboard %s", async (_, body, text, role) => {
    routes["/api/leagues/a/scoreboard"] = body;
    renderHome();
    await screen.findByRole("heading", { level: 2, name: "Alpha" });
    const line = await within(summary("Alpha")).findByText(text);
    if (role) expect(line).toHaveAttribute("role", role);
  });
});

describe("to-dos for both leagues", () => {
  it("lists them in one list, each tagged with its league, the waiver due today first", async () => {
    renderHome();
    const items = await waitFor(() => {
      const rows = todoRows();
      expect(rows).toHaveLength(2);
      return rows;
    });
    expect(items[0]).toHaveTextContent("Add Coleman, drop Bernard");
    expect(items[0]).toHaveTextContent("Alpha");
    expect(items[0]).toHaveTextContent("by Wed 4");
    expect(items[1]).toHaveTextContent("Start A over B");
    expect(items[1]).toHaveTextContent("Beta");
    expect(within(items[0]!).getByRole("button", { name: /\+2\.3.*what drives this/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add Coleman, drop Bernard" })).toHaveAttribute("href", "/moves/waivers?league=a");
    expect(screen.getByRole("link", { name: "Start A over B" })).toHaveAttribute("href", "/team/lineup?league=b");
    expect(screen.getByRole("button", { name: "Copy summary" })).toBeInTheDocument();
  });

  it("marks today on the week strip", async () => {
    renderHome();
    const today = await screen.findByText("Today");
    expect(today.closest("li")).toHaveAttribute("aria-current", "date");
    expect(today.closest("li")).toHaveTextContent("Wed 4");
    expect(today.closest("li")!.className).toContain("bg-panel");
  });

  it("says the leagues did not load instead of 'nothing to do'", async () => {
    routes["/api/leagues"] = fail("server", "boom");
    renderHome();
    expect(await screen.findAllByText(/The leagues did not load/)).not.toHaveLength(0);
    expect(screen.queryByText(/Nothing needs doing/)).not.toBeInTheDocument();
  });

  it("tells you when every kickoff of the data's week is outside the strip", async () => {
    routes["/api/week-calendar"] = ok({
      ...calendar,
      week: 8,
      kickoffs: [
        { team: "A", kickoff: "2026-11-01T13:00:00-05:00" },
        { team: "B", kickoff: null },
      ],
    });
    renderHome();
    expect(await screen.findByText(/All kickoffs for week 8 are outside/)).toBeInTheDocument();
    expect(screen.getByText(/1 teams have no kickoff time/)).toBeInTheDocument();
  });
});

describe("the week strip", () => {
  const week = () => screen.getByRole("heading", { level: 2, name: "The week" }).closest("section")!;

  it("says why there are no days while the calendar runs, has no data or fails", async () => {
    routes["/api/week-calendar"] = { status: "running", data: null, error: null, started_at: null };
    const first = renderHome();
    await screen.findByText("Add Coleman, drop Bernard");
    expect(await within(week()).findByText("Still working on the week calendar.")).toBeInTheDocument();
    first.unmount();
    routes["/api/week-calendar"] = fail("no_data", "No calendar yet.");
    const second = renderHome();
    expect(await within(await screen.findByRole("region", { name: "The week" })).findByText("No calendar yet.")).toBeInTheDocument();
    second.unmount();
    routes["/api/week-calendar"] = fail("server", "boom");
    renderHome();
    expect(await screen.findByText("The week calendar did not load, so deadlines are not shown: boom")).toHaveAttribute("role", "alert");
  });

  it("keeps the leagues it could not place on a day inside the method note", async () => {
    routes["/api/week-calendar"] = ok({ ...calendar, waivers: [calendar.waivers[0], { ...calendar.waivers[1], daily: true }] });
    renderHome();
    await within(week()).findByRole("region", { name: "Days of the week" });
    const method = within(week()).getByRole("button", { name: "How this is calculated" });
    expect(screen.queryByText(/Not available: Beta/)).not.toBeInTheDocument();
    await userEvent.click(method);
    expect(screen.getByText(/Not available: Beta: daily waivers, no single clear day/)).toBeInTheDocument();
  });
});

describe("live numbers in the league summaries", () => {
  it("shows the chance to win and both sides while a game is on, with no separate game-day panel", async () => {
    live = true;
    const { container } = renderHome();
    const alpha = await waitFor(() => {
      const a = summary("Alpha");
      expect(within(a).getByText("62%", { selector: "span.text-heading" })).toBeInTheDocument();
      return a;
    });
    expect(within(alpha).getByRole("button", { name: /62%.*what drives this/ })).toBeInTheDocument();
    expect(within(alpha).getByText(/Mine: 18\.0 so far.*3 players left/)).toBeInTheDocument();
    expect(within(alpha).getByText(/Theirs: 20\.0 so far.*4 players left/)).toBeInTheDocument();
    expect(within(alpha).getByText(/82\.0 points/)).toBeInTheDocument();
    expect(await within(summary("Beta")).findByText("Beta: no matchup in play this week.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Game day/ })).not.toBeInTheDocument();
    expect(container.querySelectorAll(".key-panel")).toHaveLength(1);
  });

  it("asks for no game-day numbers when no game is on", async () => {
    renderHome();
    await screen.findByText("Add Coleman, drop Bernard");
    await waitFor(() => expect(count("/api/status")).toBeGreaterThan(0));
    expect(count("game-day")).toBe(0);
  });

  it("drops the numbers and stops asking for them when the games end", async () => {
    live = true;
    const { client } = renderHome();
    await screen.findByText(/Mine: 18\.0 so far/);
    live = false;
    await client.invalidateQueries({ queryKey: ["api", "/api/status"] });
    await waitFor(() => expect(screen.queryByText(/Mine: 18\.0 so far/)).not.toBeInTheDocument());
    const before = count("game-day");
    await client.invalidateQueries({ queryKey: ["api"] });
    expect(count("game-day")).toBe(before);
  });

  it("says when a league's numbers did not load, and shows the no-data and running states, not a loading line", async () => {
    live = true;
    routes["/api/leagues/a/game-day"] = fail("server", "x");
    routes["/api/leagues/b/game-day"] = fail("no_data", "No game-day numbers yet.");
    const { unmount } = renderHome();
    expect(await screen.findByText("Alpha's game-day numbers did not load: x")).toHaveAttribute("role", "alert");
    expect(await screen.findByText("No game-day numbers yet.")).toBeInTheDocument();
    expect(screen.queryByText("Loading Beta's game-day numbers…")).not.toBeInTheDocument();
    unmount();
    routes["/api/leagues/a/game-day"] = { status: "running", data: null, error: null, started_at: null };
    renderHome();
    await screen.findByRole("heading", { level: 2, name: "Alpha" });
    expect(await within(summary("Alpha")).findByText("Still working on Alpha's game-day numbers.")).toBeInTheDocument();
  });

  it("keeps the last numbers with a note when a refetch fails", async () => {
    live = true;
    const { client } = renderHome();
    await screen.findByText(/Mine: 18\.0 so far/);
    broken = true;
    await client.invalidateQueries({ queryKey: ["api", "/api/leagues/a/game-day"] });
    expect(await screen.findByText(/last refresh failed/)).toBeInTheDocument();
    expect(screen.getByText(/Mine: 18\.0 so far/)).toBeInTheDocument();
  });
});
