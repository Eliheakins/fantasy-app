import { screen, waitFor } from "@testing-library/react";
import { NoticeChip } from "./NoticeChip";
import { apiKey } from "@/api/useEnvelope";
import { okReply, stubApi } from "@/test/fakeApi";
import { renderWithProviders } from "@/test/render";

const STATUS = {
  freshness: [{ source: "Sleeper", age_hours: 60, updated_at: "2026-11-01T00:00:00Z" }],
  missing_layers: ["odds"],
  simulation_behind_inputs: null,
  refresh_runs: [],
  live_refresh: { enabled: false, active: false, last_ok_at: null },
};

const HEALTH = { status: "ok", data_ready: true, data_through: "2026 week 9", built_at: new Date().toISOString(), seasons: [2026] };

const ADMIN = { email: "admin@example.com", is_admin: true, sleeper_user_id: null };
const LOCAL = { email: "local", is_admin: true, sleeper_user_id: null };
const FRIEND = { email: "friend@example.com", is_admin: false, sleeper_user_id: null };

/** Answers /api/stat/health with a plain body and every other route with the envelope; `me` is who is signed in. */
function stubFetch(status: unknown, health: unknown = HEALTH, me: unknown = ADMIN) {
  return stubApi(({ url }) =>
    url === "/api/stat/health"
      ? Response.json(health)
      : url === "/api/status"
        ? okReply(status)
        : url === "/api/auth/me"
          ? okReply(me)
          : undefined,
  );
}

const renderChip = () => renderWithProviders(<NoticeChip />, { route: "/" });
const chip = (name: RegExp | string) => screen.findByRole("link", { name });

beforeEach(() => void stubFetch(STATUS));

describe("NoticeChip", () => {
  it.each([
    ["the server's admin", ADMIN],
    ["the laptop run", LOCAL],
  ])("shows %s an amber chip with the count that links to the Admin page's warnings", async (_who, me) => {
    stubFetch(STATUS, HEALTH, me);
    renderChip();
    const link = await chip("2 warnings");
    expect(link).toHaveAttribute("href", "/admin#warnings");
    expect(link).toHaveClass("bg-warning-bg", "text-warning");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/Stale data/)).toBeNull();
  });

  it("shows a friend no chip and fetches no warnings for them", async () => {
    const calls = stubFetch(STATUS, HEALTH, FRIEND);
    renderChip();
    await waitFor(() => expect(calls.map((c) => c.url)).toContain("/api/auth/me"));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("link")).toBeNull();
    expect(calls.map((c) => c.url)).not.toContain("/api/stat/health");
  });

  it("keys the stat health like every /api GET, so refreshing the api queries reads it again", async () => {
    const calls = stubFetch(STATUS);
    const { client } = renderChip();
    await waitFor(() => expect(client.getQueryData(apiKey("/api/stat/health"))).toEqual(HEALTH));
    await client.invalidateQueries({ queryKey: ["api"] });
    expect(calls.filter((c) => c.url === "/api/stat/health")).toHaveLength(2);
  });

  it("renders nothing when the data is fresh", async () => {
    const calls = stubFetch({ ...STATUS, freshness: [], missing_layers: [] });
    renderChip();
    await waitFor(() => expect(calls.map((c) => c.url)).toContain("/api/stat/health"));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("counts stale stat data from /api/stat/health", async () => {
    const built = new Date(Date.now() - 100 * 3_600_000).toISOString();
    stubFetch({ ...STATUS, freshness: [], missing_layers: [] }, { ...HEALTH, built_at: built });
    renderChip();
    expect(await chip("1 warning")).toBeInTheDocument();
  });

  it("keeps the /api/status warnings when the health call fails", async () => {
    stubApi(({ url }) =>
      url === "/api/stat/health"
        ? new Response("boom", { status: 500 })
        : url === "/api/status"
          ? okReply(STATUS)
          : url === "/api/auth/me"
            ? okReply(ADMIN)
            : undefined,
    );
    renderChip();
    expect(await chip("2 warnings")).toBeInTheDocument();
  });

  it("counts the not-built warning even when /api/status fails", async () => {
    stubApi(({ url }) => {
      if (url === "/api/stat/health") return Response.json({ ...HEALTH, data_ready: false, built_at: null });
      if (url === "/api/auth/me") return okReply(ADMIN);
      throw new Error("status down");
    });
    renderChip();
    expect(await chip("1 warning")).toBeInTheDocument();
  });
});
