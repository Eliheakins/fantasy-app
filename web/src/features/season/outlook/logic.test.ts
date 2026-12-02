import { rankOdds, weeklyHistory, seedFill, byeSeeds, seedCaption, matchText, roundHeading, myBracketStatus } from "./logic";
import type { BracketMatch, BracketRound, OddsHistoryRow, SeasonOddsRow } from "@/lib/outlookTypes";

const odds: SeasonOddsRow[] = [
  { roster_id: 1, team_name: "Me", p_playoffs: 0.7, p_bye: 0.2, p_title: 0.1, exp_wins: 8, is_me: true },
  { roster_id: 2, team_name: "Them", p_playoffs: 0.4, p_bye: 0.1, p_title: 0.05, exp_wins: 7, is_me: false },
];
const h = (run_at: string, roster_id: number, p: number, as_of_week: number | null = run_at === "a" ? 7 : 8): OddsHistoryRow => ({
  run_at,
  roster_id,
  team_name: roster_id === 1 ? "Me" : "Them",
  p_playoffs: p,
  p_title: p / 2,
  as_of_week,
});

it("ranks by playoff odds without mutating", () => {
  const rows = [odds[1]!, odds[0]!];
  expect(rankOdds(rows).map((r) => r.roster_id)).toEqual([1, 2]);
  expect(rows[0]!.roster_id).toBe(2);
});

describe("odds history and seed logic", () => {
  it("keeps the last snapshot of each week, by week, and skips runs without a week", () => {
    const rows = [
      h("2026-10-21", 1, 0.5, 7),
      h("2026-10-24", 1, 0.55, 7),
      h("2026-10-24", 2, 0.3, 7),
      h("2026-10-28", 1, 0.7, 8),
      h("2026-10-01", 1, 0.9, null),
    ];
    expect(weeklyHistory(rows)).toEqual([
      { week: 7, run_at: "2026-10-24", "1": 0.55, "2": 0.3 },
      { week: 8, run_at: "2026-10-28", "1": 0.7 },
    ]);
  });
  it("takes the playoff cut and byes from the league's bracket size", () => {
    expect([4, 6, 8].map(byeSeeds)).toEqual([0, 2, 0]);
    expect(seedFill(8, 8)).toBe("var(--lf-forest)");
    expect(seedFill(5, 4)).toBe("var(--lf-chart-other)");
    expect(seedCaption(6)).toContain("Seeds 1 to 6 make the playoffs; 1 and 2 get a bye");
    expect(seedCaption(8)).toBe("Chance of each regular-season seed. Seeds 1 to 8 make the playoffs.");
  });
  it("colours playoff seeds Forest, the rest light grey", () => {
    expect([1, 2, 6, 7, 10].map((s) => seedFill(s, 6))).toEqual([
      "var(--lf-forest)",
      "var(--lf-forest)",
      "var(--lf-forest)",
      "var(--lf-chart-other)",
      "var(--lf-chart-other)",
    ]);
  });
});

const side = (
  roster_id: number | null,
  team_name: string | null,
  seed: number | null,
  from_kind: string | null = null,
  from_m: number | null = null,
) => ({
  roster_id,
  team_name,
  seed,
  from_kind,
  from_m,
});
const match = (over: Partial<BracketMatch> = {}): BracketMatch => ({
  m: 1,
  place: null,
  winner: null,
  t1: side(3, "A", 3),
  t2: side(6, "B", 6),
  t1_p_win: 0.58,
  t2_p_win: 0.42,
  is_mine: false,
  ...over,
});

describe("bracket text", () => {
  it("reads an open match with seeds and the chance to advance", () => {
    expect(matchText(match(), null)).toBe("Seed 3 A vs seed 6 B. A 58% to advance, B 42%.");
  });
  it("says who won a played match", () => {
    expect(matchText(match({ winner: 6 }), null)).toBe("Seed 3 A vs seed 6 B. B won.");
  });
  it("names an undecided side by the match it comes from and leaves out unknown odds", () => {
    const m = match({ t1: side(3, "A", 3), t2: side(null, null, null, "w", 1), t1_p_win: null, t2_p_win: null });
    expect(matchText(m, null)).toBe("Seed 3 A vs winner of match 1.");
    expect(matchText(match({ t2: side(null, null, null, "l", 2) }), null)).toContain("loser of match 2");
  });
  it("marks my team with (you)", () => {
    expect(matchText(match(), 3)).toContain("Seed 3 A (you) vs seed 6 B.");
  });
  it("heads a round with its weeks", () => {
    expect(roundHeading({ round: 1, weeks: [15], matches: [] })).toBe("Round 1, week 15");
    expect(roundHeading({ round: 3, weeks: [16, 17], matches: [] })).toBe("Round 3, weeks 16 and 17");
  });
});

describe("my bracket status", () => {
  const rounds = (final: Partial<BracketMatch>): BracketRound[] => [
    { round: 1, weeks: [15], matches: [match({ winner: 3 })] },
    { round: 2, weeks: [16], matches: [match({ m: 2, place: 1, ...final })] },
  ];
  it("is Champion after winning the final", () => expect(myBracketStatus(rounds({ winner: 3 }), 3)).toBe("Champion"));
  it("names the round of my first loss", () => expect(myBracketStatus(rounds({ winner: 6 }), 3)).toBe("Eliminated in round 2"));
  it("is null while alive, or with no team", () => {
    expect(myBracketStatus(rounds({}), 3)).toBeNull();
    expect(myBracketStatus(rounds({ winner: 6 }), null)).toBeNull();
  });
});

describe("title odds in the playoffs", () => {
  it("plots title odds from the playoff week and playoff odds before", () => {
    const rows = [h("a", 1, 0.5, 14), h("b", 1, 0.9, 15)];
    const pts = weeklyHistory(rows, 15);
    expect(pts.map((p) => p["1"])).toEqual([0.5, 0.45]);
    expect(weeklyHistory(rows).map((p) => p["1"])).toEqual([0.5, 0.9]);
  });
});
