import { sortByPosition, strengthStats } from "./strength";

const r = (position: string, vor_per_week: number, rank: number) => ({ position, vor_per_week, rank, teams: 12 });

describe("strength per position", () => {
  it("orders QB, RB, WR, TE, then the rest, without changing the input", () => {
    const rows = [r("K", 0.4, 6), r("TE", 1.2, 9), r("QB", 4.05, 1), r("WR", 2, 3), r("RB", -1, 12)];
    expect(sortByPosition(rows).map((x) => x.position)).toEqual(["QB", "RB", "WR", "TE", "K"]);
    expect(rows[0]!.position).toBe("K");
  });

  it("gives each position its points over a free agent and its league rank", () => {
    expect(strengthStats([r("RB", -1, 12), r("QB", 4.06, 1)])).toEqual([
      { label: "QB", value: "4.1", sub: "pts a week over a free agent · 1st of 12" },
      { label: "RB", value: "-1.0", sub: "pts a week over a free agent · 12th of 12" },
    ]);
  });
});
