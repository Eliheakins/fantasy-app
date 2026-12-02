import { mine, oddsPercent, oddsStats } from "./odds";

describe("season odds", () => {
  it("shows odds as whole percents, one decimal under 10%", () => {
    expect(oddsPercent(0.1234)).toBe("12%");
    expect(oddsPercent(0.079)).toBe("7.9%");
    expect(oddsPercent(null)).toBe("–");
  });
  it("gives the four season odds in order, with dashes when my row is missing", () => {
    const row = { is_me: true, p_playoffs: 0.71, p_bye: 0.2, p_title: 0.063, exp_wins: 9.44 } as never;
    expect(oddsStats(row).map((s) => `${s.label} ${s.value}`)).toEqual([
      "Make playoffs 71%",
      "First-round bye 20%",
      "Win the title 6.3%",
      "Expected wins 9.4",
    ]);
    expect(oddsStats(null).map((s) => s.value)).toEqual(["–", "–", "–", "–"]);
    expect(oddsStats(null).map((s) => s.key)).toEqual(["playoffs", "bye", "title", "wins"]);
  });
  it("picks my row from any rows that mark it", () => {
    expect(
      mine([
        { is_me: false, team_name: "y" },
        { is_me: true, team_name: "x" },
      ])?.team_name,
    ).toBe("x");
    expect(mine([{ is_me: false }])).toBeNull();
  });
});
