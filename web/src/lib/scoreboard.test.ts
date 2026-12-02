import { describe, expect, test } from "vitest";
import {
  finalOutcome,
  firstKickoff,
  matchupStatus,
  myMatchup,
  orderedSides,
  shownPoints,
  sideName,
  sideScore,
  sortMineFirst,
  spokenScore,
  winnerId,
} from "./scoreboard";
import { row, side } from "./scoreboardFixtures";

describe("scoreboard logic", () => {
  test("puts the viewed team first and marks it in text", () => {
    const r = row({ is_me: false }, { is_me: true });
    expect(orderedSides(r)[0].team_name).toBe("Theirs");
    expect(sideName(orderedSides(r)[0])).toBe("Theirs (you)");
  });
  test("keeps order when neither or the first side is mine", () => {
    expect(orderedSides(row())[0].team_name).toBe("Mine");
    expect(orderedSides(row({ is_me: true }))[0].team_name).toBe("Mine");
  });
});

describe("sideScore", () => {
  test("a final shows points and no win chance", () => {
    expect(sideScore(side({ points: 148.5, win_prob: null }), "Final")).toEqual({ value: "148.5", unit: "final", win: null });
  });
  test("a live game shows points so far with the projected final and win chance", () => {
    expect(sideScore(side({ points: 24.1, projected: 110, win_prob: 0.6 }), "Live")).toEqual({
      value: "24.1",
      unit: "so far",
      win: "60%",
      projected: "110.0",
    });
  });
  test("an upcoming game shows the projection and win chance", () => {
    expect(sideScore(side({ projected: 110, win_prob: 0.6 }), "Not started")).toEqual({ value: "110.0", unit: "proj", win: "60%" });
  });
});

describe("matchupStatus", () => {
  test("names final and live, and the first kickoff for an upcoming matchup", () => {
    expect(matchupStatus("Final", null)).toBe("Final");
    expect(matchupStatus("Live", null)).toBe("Live");
    expect(matchupStatus("Not started", null)).toBe("Not started");
    expect(matchupStatus("Not started", new Date("2026-11-08T18:00:00Z"))).toBe("Sun 1:00 PM");
  });
  test("the first kickoff is the earliest timed one", () => {
    const k = [
      { team: "A", kickoff: "2026-11-08T18:00:00Z" },
      { team: "B", kickoff: null },
      { team: "C", kickoff: "2026-11-06T01:15:00Z" },
    ];
    expect(firstKickoff(k)?.toISOString()).toBe("2026-11-06T01:15:00.000Z");
    expect(firstKickoff([])).toBeNull();
  });
});

describe("sortMineFirst", () => {
  test("moves my matchup to the top and keeps the rest in order", () => {
    const rows = [row({ team_name: "A" }), row({ team_name: "B", is_me: true }), row({ team_name: "C" })];
    expect(sortMineFirst(rows).map((r) => r.a.team_name)).toEqual(["B", "A", "C"]);
    expect(rows.map((r) => r.a.team_name)).toEqual(["A", "B", "C"]);
  });
});

const me = side({ roster_id: 1, points: 120, projected: 130 });
const them = side({ roster_id: 2, points: 100, projected: 140 });

describe("score rules", () => {
  test("gives the outcome of a final from the first side's view, and none while the matchup is open", () => {
    expect(finalOutcome("Final", me, them)).toBe("won");
    expect(finalOutcome("Final", them, me)).toBe("lost");
    expect(finalOutcome("Final", me, { ...them, points: 120 })).toBe("tied");
    expect(finalOutcome("Live", me, them)).toBeNull();
    expect(finalOutcome("Not started", me, them)).toBeNull();
  });

  test("names the winner of a final by roster id, and nobody for a tie or an open matchup", () => {
    expect(winnerId(row({ roster_id: 1, points: 90 }, { roster_id: 2, points: 95 }, { status: "Final" }))).toBe(2);
    expect(winnerId(row({ roster_id: 1, points: 99 }, { roster_id: 2, points: 95 }, { status: "Final" }))).toBe(1);
    expect(winnerId(row({ points: 95 }, { points: 95 }, { status: "Final" }))).toBeNull();
    expect(winnerId(row({ points: 99 }, { points: 95 }, { status: "Live" }))).toBeNull();
  });

  test("shows the projection before kickoff and the points once the game is on or over", () => {
    expect(shownPoints(me, "Not started")).toBe(130);
    expect(shownPoints(me, "Live")).toBe(120);
    expect(shownPoints(me, "Final")).toBe(120);
  });
});

describe("myMatchup", () => {
  test("finds my matchup and puts my side first", () => {
    const r = row({ team_name: "Seals" }, { team_name: "Lisan", is_me: true });
    const m = myMatchup([row({ team_name: "X" }, { team_name: "Y" }), r]);
    expect(m?.row).toBe(r);
    expect([m?.me.team_name, m?.them.team_name]).toEqual(["Lisan", "Seals"]);
  });
  test("is null without my matchup", () => {
    expect(myMatchup([row()])).toBeNull();
  });
});

describe("spokenScore", () => {
  const me = side({ team_name: "Lisan", is_me: true, points: 98.4, projected: 120, win_prob: 0.62 });
  test("reads the final points, points so far with the projected final, or the projection, with the chance to win", () => {
    expect(spokenScore(me, "Final")).toBe("Lisan (you) 98.4 points");
    expect(spokenScore(me, "Live")).toBe("Lisan (you) 98.4 so far, 120.0 projected, 62% to win");
    expect(spokenScore(me, "Not started")).toBe("Lisan (you) 120.0 projected, 62% to win");
  });
  test("takes another name for the side", () => {
    expect(spokenScore({ ...me, win_prob: null }, "Not started", "Lisan")).toBe("Lisan 120.0 projected");
  });
});
