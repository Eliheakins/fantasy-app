import { describe, expect, it } from "vitest";
import { row, side } from "@/lib/scoreboardFixtures";
import { finalOutcome, shownPoints, winnerId } from "./scoreRules";

const me = side({ roster_id: 1, points: 120, projected: 130 });
const them = side({ roster_id: 2, points: 100, projected: 140 });

describe("score rules", () => {
  it("gives the outcome of a final from the first side's view, and none while the matchup is open", () => {
    expect(finalOutcome("Final", me, them)).toBe("won");
    expect(finalOutcome("Final", them, me)).toBe("lost");
    expect(finalOutcome("Final", me, { ...them, points: 120 })).toBe("tied");
    expect(finalOutcome("Live", me, them)).toBeNull();
    expect(finalOutcome("Not started", me, them)).toBeNull();
  });

  it("names the winner of a final by roster id, and nobody for a tie or an open matchup", () => {
    expect(winnerId(row({ roster_id: 1, points: 90 }, { roster_id: 2, points: 95 }, { status: "Final" }))).toBe(2);
    expect(winnerId(row({ roster_id: 1, points: 99 }, { roster_id: 2, points: 95 }, { status: "Final" }))).toBe(1);
    expect(winnerId(row({ points: 95 }, { points: 95 }, { status: "Final" }))).toBeNull();
    expect(winnerId(row({ points: 99 }, { points: 95 }, { status: "Live" }))).toBeNull();
  });

  it("shows the projection before kickoff and the points once the game is on or over", () => {
    expect(shownPoints(me, "Not started")).toBe(130);
    expect(shownPoints(me, "Live")).toBe(120);
    expect(shownPoints(me, "Final")).toBe(120);
  });
});
