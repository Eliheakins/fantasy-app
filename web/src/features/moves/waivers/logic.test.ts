import { describe, expect, it } from "vitest";
import { filterStash, playoffWeeksOf, type StashRow, stashFilterOf, stashOptions, titleErrorNote } from "./logic";

describe("playoffWeeksOf", () => {
  it("spans the league's playoff weeks", () => {
    expect(playoffWeeksOf({ playoff_week_start: 15, playoff_weeks: 3 })).toEqual({ first: 15, last: 17 });
  });
  it("is null until the league's playoff weeks are known", () => {
    expect(playoffWeeksOf(undefined)).toBeNull();
    expect(playoffWeeksOf({ playoff_week_start: null, playoff_weeks: 3 })).toBeNull();
    expect(playoffWeeksOf({ playoff_week_start: 15, playoff_weeks: null })).toBeNull();
    expect(playoffWeeksOf({ playoff_week_start: 15, playoff_weeks: 0 })).toBeNull();
  });
});

const stashRow = (id: string, isMine: boolean): StashRow => ({
  gsis_id: id,
  full_name: id,
  position: "RB",
  status: "IR",
  owner: isMine ? "Me" : null,
  is_mine: isMine,
  ir_eligible: true,
  first_week: 14,
  playoff_points: 20,
});

describe("stash filter", () => {
  const rows = [stashRow("a", false), stashRow("b", true), stashRow("c", false)];
  it("reads ?stash=fa and ?stash=mine, anything else is all", () => {
    expect(stashFilterOf("fa")).toBe("fa");
    expect(stashFilterOf("mine")).toBe("mine");
    expect(stashFilterOf(null)).toBe("all");
    expect(stashFilterOf("x")).toBe("all");
  });
  it("keeps free agents, my players or every row", () => {
    expect(filterStash(rows, "fa").map((r) => r.gsis_id)).toEqual(["a", "c"]);
    expect(filterStash(rows, "mine").map((r) => r.gsis_id)).toEqual(["b"]);
    expect(filterStash(rows, "all")).toHaveLength(3);
  });
  it("labels each choice with its count", () => {
    expect(stashOptions(rows).map((o) => o.label)).toEqual(["All 3", "Free agents 2", "Yours 1"]);
  });
});

describe("titleErrorNote", () => {
  it("names the largest title error once, in percentage points", () => {
    expect(titleErrorNote([{ se_title: 0.002 }, { se_title: 0.0018 }, { se_title: null }])).toBe(
      "Title odds carry an error of up to ±0.2 pp.",
    );
  });
  it("says nothing without an error", () => {
    expect(titleErrorNote([{ se_title: null }])).toBe("");
    expect(titleErrorNote([])).toBe("");
  });
});
