import { screen } from "@testing-library/react";
import Admin from "./Admin";
import { okReply, stubApi } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { renderWithProviders } from "@/test/render";

const STATUS = {
  freshness: [],
  missing_layers: ["odds"],
  simulation_behind_inputs: null,
  refresh_runs: [],
  live_refresh: { enabled: false, active: false, last_ok_at: null },
};
const REFRESH = { state: "idle", queued: 0, last_finished_at: null, last_run_failed: false, runs: [] };

beforeEach(() => {
  stubApi(({ url }) =>
    url === "/api/stat/health"
      ? Response.json({ status: "ok", data_ready: true, data_through: null, built_at: null, seasons: [] })
      : url === "/api/status"
        ? okReply(STATUS)
        : url === "/api/unmatched"
          ? okReply({ count: 0, names: [] })
          : url === "/api/auth/me"
            ? okReply({ email: "admin@example.com", is_admin: true, sleeper_user_id: null })
            : url === "/api/admin/accounts"
              ? okReply([])
              : url === "/api/admin/refresh"
                ? okReply(REFRESH)
                : undefined,
  );
});

describe("Admin page", () => {
  it("opens on the data warnings, which /admin#warnings links to, then people and the refresh", async () => {
    const { container } = renderWithProviders(<Admin />, { route: "/admin" });

    expect(await screen.findByText("Running without: odds.")).toBeInTheDocument();
    expectPageShape(container, ["Data warnings", "People", "Refresh"]);
    expect(screen.getByRole("heading", { name: "Data warnings" }).closest("section")).toHaveAttribute("id", "warnings");
  });
});
