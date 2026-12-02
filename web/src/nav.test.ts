import { EXTRA_TITLES, NAV_TABS, PAGE_TITLES, tabOf, WEEK_PATHS } from "./nav";

const paths = NAV_TABS.flatMap((tab) => tab.subs.map((sub) => sub.path));

describe("nav tabs", () => {
  it("are the five tabs in order, each with sub-pages", () => {
    expect(NAV_TABS.map((t) => t.label)).toEqual(["Home", "My team", "Adds & trades", "League", "Players"]);
    for (const tab of NAV_TABS) expect(tab.subs.length, tab.label).toBeGreaterThan(0);
  });

  it("give every page a unique path, none of them also an extra route", () => {
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toHaveLength(16);
    for (const path of paths) expect(Object.keys(EXTRA_TITLES)).not.toContain(path);
  });

  it("lists the week-following pages from the nav", () => {
    for (const path of WEEK_PATHS) expect(paths).toContain(path);
  });

  it("follow ?week= only on My team's Overview and Lineup (League pages take no week)", () => {
    expect([...WEEK_PATHS]).toEqual(["/team", "/team/lineup"]);
  });

  it("give no two tabs the same first path segment (tabOf relies on it)", () => {
    const sections = NAV_TABS.map((tab) => new Set(tab.subs.map((sub) => `/${sub.path.split("/")[1] ?? ""}`)));
    for (const [i, own] of sections.entries()) {
      for (const other of sections.slice(i + 1)) expect([...own].filter((s) => other.has(s))).toEqual([]);
    }
  });
});

describe("tabOf", () => {
  it.each([
    ["/", "Home"],
    ["/scores", "Home"],
    ["/team", "My team"],
    ["/team/since/", "My team"],
    ["/moves/streaming", "Adds & trades"],
    ["/league/tables", "League"],
    ["/players/find", "Players"],
    ["/players/00-0033873", "Players"],
  ])("puts %s in %s", (pathname, label) => {
    expect(tabOf(pathname)?.label).toBe(label);
  });

  it.each(["/ask", "/model", "/my-leagues", "/nope"])("puts %s in no tab", (pathname) => {
    expect(tabOf(pathname)).toBeUndefined();
  });
});

describe("page titles", () => {
  it("name an overview by its tab and any other page by its label and tab", () => {
    expect(PAGE_TITLES["/"]).toBe("Home");
    expect(PAGE_TITLES["/scores"]).toBe("Scores · Home");
    expect(PAGE_TITLES["/league"]).toBe("League");
    expect(PAGE_TITLES["/moves/waivers"]).toBe("Waivers · Adds & trades");
    expect(PAGE_TITLES["/players/find"]).toBe("Find players · Players");
    expect(Object.keys(PAGE_TITLES)).toEqual(paths);
  });
});
