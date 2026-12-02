import { screen, waitFor } from "@testing-library/react";
import { HEALTH, ME, STATUS_FINE, errorReply, okReply, type Reply, stubApi } from "@/test/fakeApi";
import { DataWarnings } from "./DataWarnings";
import { renderWithProviders } from "@/test/render";

const STATUS = {
  ...STATUS_FINE,
  freshness: [{ source: "Sleeper", age_hours: 60, updated_at: "2026-11-01T00:00:00Z" }],
  missing_layers: ["odds"],
  refresh_runs: [{ stage: "digest", finished_at: "2026-11-05T06:00:00+00:00", status: "failed", error: "boom" }],
};

const { admin: ADMIN, local: LOCAL } = ME;
const NONE = { count: 0, names: [] };

type Replies = { status?: Reply; unmatched?: Reply; me?: object };

function stub({ status = okReply(STATUS), unmatched = okReply(NONE), me = ADMIN }: Replies = {}) {
  return stubApi(({ url }) =>
    url === "/api/stat/health"
      ? Response.json(HEALTH)
      : url === "/api/status"
        ? status
        : url === "/api/unmatched"
          ? unmatched
          : url === "/api/auth/me"
            ? okReply(me)
            : undefined,
  );
}

const open = () => renderWithProviders(<DataWarnings />, { route: "/admin" });

describe("DataWarnings", () => {
  it("lists every data warning, a failed refresh step included", async () => {
    stub();
    open();
    expect(await screen.findByText(/Stale data: Sleeper \(60 hours old\)/)).toBeInTheDocument();
    expect(screen.getByText("Running without: odds.")).toBeInTheDocument();
    expect(screen.getByText("Refresh step digest failed: boom.")).toBeInTheDocument();
    expect(screen.queryByText("No data warnings.")).toBeNull();
  });

  it("adds the players with no nflverse history, by name", async () => {
    stub({ status: okReply(STATUS_FINE), unmatched: okReply({ count: 2, names: ["Rookie A (WR, PIT)", "Rookie B (RB, NYJ)"] }) });
    open();
    expect(await screen.findByText("2 active players have no nflverse history yet.")).toBeInTheDocument();
    expect(screen.getByText("Rookie A (WR, PIT), Rookie B (RB, NYJ)")).toBeInTheDocument();
    expect(screen.queryByText("No data warnings.")).toBeNull();
  });

  it("says so when there is nothing to warn about", async () => {
    stub({ status: okReply(STATUS_FINE) });
    open();
    expect(await screen.findByText("No data warnings.")).toBeInTheDocument();
    expect(screen.queryByText(/nflverse history/)).toBeNull();
  });

  it.each([
    ["the status", { status: errorReply("internal", "status broke", 500) }, "status broke"],
    ["the unmatched players", { unmatched: errorReply("internal", "unmatched broke", 500) }, "unmatched broke"],
  ])("shows the error state when %s fail to load", async (_what, replies, message) => {
    stub(replies);
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByText("No data warnings.")).toBeNull();
  });

  it.each([
    ["the laptop run", LOCAL, "make refresh"],
    ["the server's admin", ADMIN, "Use Refresh now, below."],
  ])("tells %s how to refresh", async (_who, me, hint) => {
    stub({ me });
    open();
    await screen.findByText("Running without: odds.");
    await waitFor(() => expect(screen.getByText(hint)).toBeInTheDocument());
  });
});
