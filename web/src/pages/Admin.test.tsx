import { screen } from "@testing-library/react";
import Admin from "./Admin";
import { HEALTH, ME, STATUS_FINE, okReply, stubApi } from "@/test/fakeApi";
import { expectPageShape } from "@/test/pageShape";
import { renderWithProviders } from "@/test/render";

const STATUS = { ...STATUS_FINE, missing_layers: ["odds"] };
const REFRESH = { state: "idle", queued: 0, last_finished_at: null, last_run_failed: false, runs: [] };

beforeEach(() => {
  stubApi(({ url }) =>
    url === "/api/stat/health"
      ? Response.json(HEALTH)
      : url === "/api/status"
        ? okReply(STATUS)
        : url === "/api/unmatched"
          ? okReply({ count: 0, names: [] })
          : url === "/api/auth/me"
            ? okReply(ME.admin)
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
