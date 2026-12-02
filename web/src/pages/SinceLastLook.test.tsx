import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { stubApi } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { renderWithProviders } from "@/test/render";
import SinceLastLook from "./SinceLastLook";

const ok = (data: unknown) => ({ status: "ok", data, error: null, started_at: null });
const leagues = [
  { league_key: "a", name: "Alpha", roster_id: 1 },
  { league_key: "b", name: "Beta", roster_id: 2 },
];
const idea = {
  kind: "waiver",
  partner: null,
  get: "Coleman",
  give: "Bernard",
  rank: 1,
  playoff_delta: 0.023,
  title_delta: 0.01,
  se_title: 0.001,
  delta_points: 3.1,
};
const digest = (waivers: unknown[]) =>
  ok({
    last_week: {
      week: 6,
      roster_id: 1,
      team_name: "Lisan",
      opponent: "Eggplant",
      points: 137.8,
      opp_points: 76.4,
      result: "W",
      bench_points_left: 33.3,
      luck: 0.22,
    },
    performance: [],
    watch: [],
    odds_change: [
      {
        roster_id: 1,
        team_name: "Lisan",
        is_me: true,
        as_of_week: 7,
        prev_as_of_week: 6,
        p_playoffs: 0.86,
        p_title: 0.24,
        d_playoffs: -0.305,
        d_title: 0,
      },
    ],
    waivers,
    trades: [],
    ideas: {
      is_mine: true,
      created_at: "2026-11-03T08:00:00+00:00",
      as_of_week: 7,
      current_week: 7,
      trade_deadline: 11,
      deadline_passed: false,
    },
  });
let routes: Record<string, object>;
let urls: string[] = [];
const OLD_VISIT = "2026-11-01T10:00:00.000Z";
const statusChangesSince = (at: string) => `/api/leagues/a/status-changes?since=${encodeURIComponent(at)}`;
const fail = (message: string) => ({ status: "error", data: null, error: { code: "server", message }, started_at: null });
const team = (roster_id: number, team_name: string, is_me: boolean) => ({ roster_id, team_name, is_me, record: "1-0" });

beforeEach(() => {
  urls = [];
  routes = {
    "/api/leagues": ok(leagues),
    "/api/leagues/a/digest": digest([idea]),
    "/api/leagues/a/actions?stored_adds=true": ok([{ kind: "Lineup", text: "Start A over B (+3.0 points)", delta_points: 3 }]),
    "/api/leagues/a/odds-history": ok([
      { run_at: "2026-10-30T10:00:00", roster_id: 1, p_playoffs: 0.5, p_title: 0.1 },
      { run_at: "2026-11-03T10:00:00", roster_id: 1, p_playoffs: 0.58, p_title: 0.1 },
    ]),
    [statusChangesSince(OLD_VISIT)]: ok([{ sleeper_id: "s1", full_name: "James Cook III", before: null, after: "Out" }]),
  };
  window.localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-04T15:00:00Z"));
  stubApi(({ url }) => {
    urls.push(url);
    const body = routes[url];
    return body === undefined ? undefined : { body };
  });
});
afterEach(() => {
  vi.useRealTimers();
});

const renderSince = () => renderWithProviders(<SinceLastLook />, { route: "/team/since", league: true });
const visitAt = (key: string) => JSON.parse(window.localStorage.getItem(`fantasy.lastVisit.${key}`) ?? "null");

describe("Since last look page", () => {
  it("opens on last week in numbers under a hidden h1, then the digest sections in order", async () => {
    const { container } = renderSince();
    const strip = await screen.findByRole("region", { name: "Last week in numbers" });
    expect(screen.getByRole("heading", { level: 1, name: "Since last look" }).className).toBe("sr-only");
    expectPageShape(container, ["Against projection", "Season odds change", "Players to watch", "Top waiver adds", "Trade ideas"]);
    expect(within(strip).getByText("Week 6").nextElementSibling).toHaveTextContent("Won");
    expect(within(strip).getByText("137.8–76.4 vs Eggplant")).toBeInTheDocument();
    expect(within(strip).getByText("86%")).toBeInTheDocument();
    expect(within(strip).getByRole("button", { name: /-30\.5.*what drives this/ })).toBeInTheDocument();
    expect(within(strip).getByText("33.3")).toBeInTheDocument();
    expect(await within(strip).findByText("Start A over B")).toBeInTheDocument();
    expect(urls.some((u) => u.startsWith("/api/leagues/b/"))).toBe(false); // the selected league only
  });
});

describe("Since you last looked", () => {
  it("says it is the first visit, then stores the time after showing", async () => {
    renderSince();
    expect(await screen.findByText("First visit: we'll show changes from next time.")).toBeInTheDocument();
    await waitFor(() => expect(visitAt("a")).toMatchObject({ adds: ["Coleman"] }));
    expect(urls.some((u) => u.includes("status-changes"))).toBe(false); // nothing to compare with yet
  });

  it("shows odds change, status change and a new add since the stored visit, before overwriting it", async () => {
    window.localStorage.setItem("fantasy.lastVisit.a", JSON.stringify({ at: OLD_VISIT, adds: ["Old"] }));
    renderSince();
    expect(await screen.findByText(/James Cook III: healthy to Out/)).toBeInTheDocument();
    expect(screen.getByText(/Since you last looked \(/)).toBeInTheDocument();
    expect(screen.getByText(/New on your waiver list: Coleman/)).toBeInTheDocument();
    expect(screen.getByText(/Season odds:/)).toHaveTextContent("+8.0");
    expect(screen.getByRole("button", { name: /\+8\.0.*what drives this/ })).toBeInTheDocument();
    expect(urls.some((u) => u.includes("status-changes?since=2026-11-01T10%3A00%3A00.000Z"))).toBe(true);
    await waitFor(() => expect(visitAt("a").at).toBe("2026-11-04T15:00:00.000Z"));
  });

  it("works when storage throws", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    renderSince();
    expect(await screen.findByText("First visit: we'll show changes from next time.")).toBeInTheDocument();
  });

  it("keeps the stored visit when the page is reloaded within half an hour", async () => {
    const recent = { at: "2026-11-04T14:50:00.000Z", adds: ["Old"] };
    routes[statusChangesSince(recent.at)] = ok([]);
    window.localStorage.setItem("fantasy.lastVisit.a", JSON.stringify(recent));
    renderSince();
    expect(await screen.findByText(/New on your waiver list: Coleman/)).toBeInTheDocument();
    expect(visitAt("a")).toEqual(recent);
  });

  it("compares the whole add list, not only the part that is stored", async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...idea, rank: i, get: `Add${i}` }));
    routes["/api/leagues/a/digest"] = digest(many);
    window.localStorage.setItem("fantasy.lastVisit.a", JSON.stringify({ at: OLD_VISIT, adds: many.map((m) => m.get) }));
    renderSince();
    expect(await screen.findByText(/James Cook III/)).toBeInTheDocument();
    expect(screen.queryByText(/New on your waiver list/)).not.toBeInTheDocument();
    await waitFor(() => expect(visitAt("a").adds).toHaveLength(8));
  });

  it.each([
    ["/api/leagues/a/odds-history", "the season odds history"],
    [statusChangesSince(OLD_VISIT), "the player status changes"],
  ])("names what failed and keeps the stored visit when %s errors", async (url, what) => {
    routes[url] = fail("boom");
    const stored = { at: OLD_VISIT, adds: ["Old"] };
    window.localStorage.setItem("fantasy.lastVisit.a", JSON.stringify(stored));
    renderSince();
    expect(await screen.findByText(new RegExp(`${what} did not load`))).toBeInTheDocument();
    expect(screen.queryByText(/No changes since then/)).not.toBeInTheDocument();
    await screen.findByText("Start A over B");
    expect(visitAt("a")).toEqual(stored);
  });
});

describe("Since last look for another team", () => {
  it("shows the viewed team's digest without your since-last-look line, and keeps your stored visit", async () => {
    routes["/api/leagues/a/teams"] = ok([team(1, "Lisan", true), team(2, "Rival", false)]);
    routes["/api/leagues/a/digest?team=2"] = routes["/api/leagues/a/digest"]!;
    routes["/api/leagues/a/actions?stored_adds=true&team=2"] = routes["/api/leagues/a/actions?stored_adds=true"]!;
    const stored = { at: OLD_VISIT, adds: ["Old"] };
    window.localStorage.setItem("fantasy.lastVisit.a", JSON.stringify(stored));
    renderWithProviders(<SinceLastLook />, { route: "/team/since?league=a&team=2", league: true, team: true });
    const strip = await screen.findByRole("region", { name: "Last week in numbers" });
    expect(await within(strip).findByText("Start A over B")).toBeInTheDocument();
    expect(within(strip).queryByText(/Since you last looked|First visit/)).not.toBeInTheDocument();
    expect(urls.some((u) => /odds-history|status-changes/.test(u))).toBe(false);
    expect(visitAt("a")).toEqual(stored);
  });
});
