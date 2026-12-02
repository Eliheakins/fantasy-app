import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { LegacyView, redirectRoutes } from "./redirects";

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function landing(entry: string): URL {
  const router = createMemoryRouter([...redirectRoutes, { path: "*", element: <Where /> }], { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
  return new URL(screen.getByTestId("where").textContent ?? "", "http://x");
}

const SHARED = "league=a&team=2&week=5";

describe("old paths redirect to the new IA", () => {
  it.each([
    ["/lineup", "/team/lineup"],
    ["/season", "/league"],
    ["/players", "/players/find"],
    ["/waivers", "/moves/waivers"],
    ["/trades", "/moves/trades"],
    ["/outlook", "/league/odds"],
    ["/scoreboard", "/scores"],
    ["/digest", "/team/since"],
    ["/scorecard", "/model"],
  ])("%s lands on %s keeping league, team, week and other params", (from, to) => {
    const url = landing(`${from}?${SHARED}&x=1`);
    expect(url.pathname).toBe(to);
    expect(url.search).toBe(`?${SHARED}&x=1`);
  });

  it("/lineup?view=ahead lands on /team/weeks, dropping the view it used", () => {
    const url = landing(`/lineup?${SHARED}&view=ahead`);
    expect(url.pathname).toBe("/team/weeks");
    expect(url.search).toBe(`?${SHARED}`);
  });

  it("/explore lands on /players/find keeping Explore's own params", () => {
    const url = landing(`/explore?${SHARED}&p=00-0033873&s=rec_yards&s=rec_receptions&by=week`);
    expect(url.pathname).toBe("/players/find");
    expect(url.searchParams.getAll("s")).toEqual(["rec_yards", "rec_receptions"]);
    expect(url.searchParams.get("p")).toBe("00-0033873");
    expect(url.searchParams.get("team")).toBe("2");
  });

  it("a redirect with no query lands with no query", () => {
    expect(landing("/season").search).toBe("");
  });

  it("keeps the hash", () => {
    const router = createMemoryRouter([...redirectRoutes, { path: "*", element: <Where /> }], { initialEntries: ["/season?week=2#luck"] });
    render(<RouterProvider router={router} />);
    expect(router.state.location.hash).toBe("#luck");
  });
});

describe("LegacyView", () => {
  function at(entry: string): URL {
    const page = (
      <LegacyView views={{ fa: "/moves/waivers" }}>
        <p data-testid="where">page</p>
      </LegacyView>
    );
    const router = createMemoryRouter(
      [
        { path: "/moves", element: page },
        { path: "*", element: <Where /> },
      ],
      { initialEntries: [entry] },
    );
    render(<RouterProvider router={router} />);
    return new URL(router.state.location.pathname + router.state.location.search + router.state.location.hash, "http://x");
  }

  it("sends a known old view to its page, dropping only view", () => {
    const url = at(`/moves?${SHARED}&view=fa#top`);
    expect(url.pathname).toBe("/moves/waivers");
    expect(url.search).toBe(`?${SHARED}`);
    expect(url.hash).toBe("#top");
  });

  it.each(["", "&view=all", "&view=constructor"])("shows the page for %s", (extra) => {
    const url = at(`/moves?${SHARED}${extra}`);
    expect(url.pathname).toBe("/moves");
    expect(screen.getByTestId("where")).toHaveTextContent("page");
  });
});
