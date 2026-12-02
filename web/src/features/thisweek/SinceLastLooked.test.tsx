import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { SinceLastLooked } from "./SinceLastLooked";
import { stubApi } from "@/test/fakeApi";
import { renderWithProviders } from "@/test/render";

const ok = (data: unknown) => ({ status: "ok", data, error: null, started_at: null });
const leagues = [
  { league_key: "a", name: "Alpha", roster_id: 1 },
  { league_key: "b", name: "Beta", roster_id: 2 },
];
const idea = { kind: "waiver", get: "Coleman", give: "Bernard", rank: 1, playoff_delta: 0.023, delta_points: 3.1 };
const digest = (waivers: unknown[]) => ok({ waivers, ideas: {} });
let routes: Record<string, object>;

let urls: string[] = [];
beforeEach(() => {
  urls = [];
  routes = {
    "/api/leagues": ok(leagues),
    "/api/leagues/a/digest": digest([idea]),
    "/api/leagues/b/digest": digest([]),
    "/api/leagues/a/odds-history": ok([
      { run_at: "2026-10-30T10:00:00", roster_id: 1, p_playoffs: 0.5, p_title: 0.1 },
      { run_at: "2026-11-03T10:00:00", roster_id: 1, p_playoffs: 0.58, p_title: 0.1 },
    ]),
    "/api/leagues/b/odds-history": ok([]),
    "/api/leagues/a/status-changes": ok([{ sleeper_id: "s1", full_name: "James Cook III", before: null, after: "Out" }]),
    "/api/leagues/b/status-changes": ok([]),
  };
  window.localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-04T15:00:00Z"));
  stubApi(({ url }) => {
    urls.push(url);
    const body = routes[url.split("?")[0] ?? ""];
    return body === undefined ? undefined : { body };
  });
});
afterEach(() => {
  vi.useRealTimers();
});

const renderSince = () => renderWithProviders(<SinceLastLooked />, { route: "/" });
const visitAt = (key: string) => JSON.parse(window.localStorage.getItem(`fantasy.lastVisit.${key}`) ?? "null");

describe("Since you last looked", () => {
  it("says it is the first visit, then stores the time after showing", async () => {
    renderSince();
    expect((await screen.findAllByText("First visit: we'll show changes from next time.")).length).toBe(2);
    await waitFor(() => expect(visitAt("a")).toMatchObject({ adds: ["Coleman"] }));
    expect(visitAt("b")).toMatchObject({ adds: [] });
    expect(urls.some((u) => u.includes("status-changes"))).toBe(false); // nothing to compare with yet
  });

  it("shows odds change, status change and a new add since the stored visit, before overwriting it", async () => {
    window.localStorage.setItem("fantasy.lastVisit.a", JSON.stringify({ at: "2026-11-01T10:00:00.000Z", adds: ["Old"] }));
    renderSince();
    expect(await screen.findByText(/James Cook III: healthy to Out/)).toBeInTheDocument();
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
    expect((await screen.findAllByText("First visit: we'll show changes from next time.")).length).toBe(2);
  });

  it("keeps the stored visit when the page is reloaded within half an hour", async () => {
    const recent = { at: "2026-11-04T14:50:00.000Z", adds: ["Old"] };
    window.localStorage.setItem("fantasy.lastVisit.a", JSON.stringify(recent));
    renderSince();
    expect(await screen.findByText(/New on your waiver list: Coleman/)).toBeInTheDocument();
    await waitFor(() => expect(visitAt("b")).not.toBeNull()); // b was a first visit and is stored
    expect(visitAt("a")).toEqual(recent);
  });

  it("compares the whole add list, not only the part that is stored", async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...idea, get: `Add${i}` }));
    routes["/api/leagues/a/digest"] = digest(many);
    window.localStorage.setItem("fantasy.lastVisit.a", JSON.stringify({ at: "2026-11-01T10:00:00.000Z", adds: many.map((m) => m.get) }));
    renderSince();
    expect(await screen.findByText(/James Cook III/)).toBeInTheDocument();
    expect(screen.queryByText(/New on your waiver list/)).not.toBeInTheDocument();
    await waitFor(() => expect(visitAt("a").adds).toHaveLength(8));
  });
});
