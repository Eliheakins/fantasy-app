import type { League } from "@/api/types";
import { row } from "@/lib/scoreboardFixtures";
import {
  actionPoints,
  actionShare,
  myMatchupScore,
  myOdds,
  oddsPercent,
  oddsStats,
  actionSentence,
  teamLine,
  topAction,
  worthActing,
  type WinProbability,
} from "./logic";

const league = {
  team_name: "Lisan",
  wins: 4,
  losses: 2,
  ties: 0,
  record: "4-2",
  points_for: 854.72,
  current_week: 7,
} as League;
const option = (o: string, win_prob: number, share_better = 0.5) =>
  ({ option: o, win_prob, share_better }) as WinProbability["options"][number];
const wp = { options: [option("max_points", 0.62), option("win_prob", 0.7, 0.8)] } as WinProbability;

describe("home logic", () => {
  it("builds the team line with fallbacks", () => {
    expect(teamLine(league)).toBe("Lisan · 4-2 · 854.7 points for");
    expect(teamLine({ ...league, team_name: null, wins: null, points_for: null })).toBe("no record yet · no points yet");
  });
  it("shows odds as whole percents, one decimal under 10%", () => {
    expect(oddsPercent(0.1234)).toBe("12%");
    expect(oddsPercent(0.079)).toBe("7.9%");
    expect(oddsPercent(null)).toBe("–");
  });
  it("gives the four season odds in order, with dashes when my row is missing", () => {
    const mine = { is_me: true, p_playoffs: 0.71, p_bye: 0.2, p_title: 0.063, exp_wins: 9.44 } as never;
    expect(oddsStats(mine).map((s) => `${s.label} ${s.value}`)).toEqual([
      "Make playoffs 71%",
      "First-round bye 20%",
      "Win the title 6.3%",
      "Expected wins 9.4",
    ]);
    expect(oddsStats(null).map((s) => s.value)).toEqual(["–", "–", "–", "–"]);
    expect(oddsStats(null).map((s) => s.key)).toEqual(["playoffs", "bye", "title", "wins"]);
  });
  it("strips the confidence word and the point gain from an action sentence", () => {
    expect(actionSentence("Lean: start A over B (98.6% vs 98.3% to win)")).toBe("start A over B (98.6% vs 98.3% to win)");
    expect(actionSentence("Add X, drop Y: +0.7% playoff odds, +2.9 points")).toBe("Add X, drop Y: +0.7% playoff odds");
  });
  it("keeps only actions outside the noise band", () => {
    const win = (t: string) => ({ kind: "Win probability", text: t });
    expect(worthActing(win("Clear: a (98.6% vs 98.3% to win)"), 0.8)).toBe(false);
    expect(worthActing(win("Clear: a (62.0% vs 60.0% to win)"), 0.8)).toBe(true);
    expect(worthActing(win("Lean: a (62.0% vs 60.0% to win)"), 0.5)).toBe(false);
    expect(worthActing({ kind: "Waiver", text: "Add X: +0.2 points", delta_points: 0.2 }, null)).toBe(false);
    expect(worthActing({ kind: "Waiver", text: "Add X: +2.9 points", delta_points: 2.9 }, null)).toBe(true);
  });
  it("picks the first action outside the noise as the one to do now", () => {
    const noise = { kind: "Win probability", text: "Clear: a (98.6% vs 98.3% to win)" };
    const add = { kind: "Waiver", text: "Add X: +2.9 points", delta_points: 2.9 };
    expect(topAction([noise, add], wp)).toBe(add);
    expect(topAction([noise], wp)).toBeNull();
    expect(topAction([], null)).toBeNull();
  });
  it("picks my row", () => {
    expect(myOdds([{ is_me: false }, { is_me: true, team_name: "x" }] as never)?.team_name).toBe("x");
  });
  it("reads the gain out of action text", () => {
    expect(actionPoints("Start A over B (+4.1 points)")).toBe(4.1);
    expect(actionPoints("Add X: +1.0% playoff odds, -0.3 points")).toBe(-0.3);
    expect(actionPoints("Chase is Out and in your lineup")).toBeNull();
  });
  it("gives confidence only to the win-probability action", () => {
    expect(actionShare({ kind: "Win probability", text: "" }, wp)).toBe(0.8);
    expect(actionShare({ kind: "Lineup", text: "" }, wp)).toBeNull();
  });
});

describe("myMatchupScore", () => {
  const me = { team_name: "Lisan", is_me: true, points: 119.8, projected: 130 };
  const them = { team_name: "Seals", points: 188.1, projected: 120 };
  it("reads my final score, the opponent and the outcome, my side first whichever side I am on", () => {
    expect(myMatchupScore([row(them, me, { status: "Final" })])).toEqual({
      status: "Final",
      me: 119.8,
      them: 188.1,
      opponent: "Seals",
      outcome: "Lost",
    });
  });
  it("gives points so far while live and projections before kickoff, with no outcome", () => {
    expect(myMatchupScore([row(me, them, { status: "Live" })])).toMatchObject({ me: 119.8, them: 188.1, outcome: null });
    expect(myMatchupScore([row(me, them, { status: "Not started" })])).toMatchObject({ me: 130, them: 120, outcome: null });
  });
  it("is null without my matchup", () => {
    expect(myMatchupScore([row(them, { ...them, team_name: "Other" })])).toBeNull();
    expect(myMatchupScore([])).toBeNull();
  });
});
