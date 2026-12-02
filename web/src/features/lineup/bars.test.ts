import { row } from "@/lib/scoreboardFixtures";
import { matchupBars } from "./bars";

const me = { team_name: "Lisan", is_me: true, points: 100, projected: 120 };
const them = { team_name: "Seals", points: 50, projected: 150 };

describe("matchupBars", () => {
  it("draws final points on one scale, the bigger total filling the track, my side first", () => {
    const out = matchupBars([row(them, me, { status: "Final" })])!;
    expect(out.status).toBe("Final");
    expect(out.bars.map((b) => [b.name, b.mine, b.value, b.scoredFraction, b.restFraction])).toEqual([
      ["Lisan", true, 100, 1, 0],
      ["Seals", false, 50, 0.5, 0],
    ]);
  });

  it("while live, draws points so far solid and the projected rest lighter", () => {
    const [mine, theirs] = matchupBars([row(me, them, { status: "Live" })])!.bars;
    // scales to Seals' 150 projected: 50 scored plus 100 to come
    expect(mine).toMatchObject({ value: 100, scored: 100, rest: 20 });
    expect(mine!.scoredFraction).toBeCloseTo(100 / 150);
    expect(mine!.restFraction).toBeCloseTo(20 / 150);
    expect(theirs).toMatchObject({ scored: 50, rest: 100, scoredFraction: 50 / 150, restFraction: 100 / 150 });
  });

  it("never draws a negative rest when a team is past its projection", () => {
    const [mine] = matchupBars([row({ ...me, points: 130 }, them, { status: "Live" })])!.bars;
    expect(mine!.rest).toBe(0);
  });

  it("before kickoff, draws the projections", () => {
    const [mine, theirs] = matchupBars([row(me, them, { status: "Not started" })])!.bars;
    expect(mine).toMatchObject({ value: 120, scored: 0, rest: 120, restFraction: 0.8 });
    expect(theirs).toMatchObject({ value: 150, restFraction: 1 });
  });

  it("words each bar for a screen reader by the team's name", () => {
    const out = matchupBars([row(me, them, { status: "Live" })])!;
    expect(out.bars.map((b) => b.spoken)).toEqual([
      "Lisan 100.0 so far, 120.0 projected, 60% to win",
      "Seals 50.0 so far, 150.0 projected, 40% to win",
    ]);
  });

  it("is null without my matchup, and draws nothing on an all-zero week", () => {
    expect(matchupBars([row(them, { ...them, team_name: "Other" })])).toBeNull();
    const zero = { points: 0, projected: 0 };
    expect(matchupBars([row({ ...me, ...zero }, { ...them, ...zero }, { status: "Final" })])!.bars.map((b) => b.scoredFraction)).toEqual([
      0, 0,
    ]);
  });
});
