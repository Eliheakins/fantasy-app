import { actionPoints, actionSentence, actionShare, topAction, worthActing } from "./actions";
import type { WinProbability } from "./logic";

const option = (o: string, win_prob: number, share_better = 0.5) =>
  ({ option: o, win_prob, share_better }) as WinProbability["options"][number];
const wp = { options: [option("max_points", 0.62), option("win_prob", 0.7, 0.8)] } as WinProbability;

describe("actions", () => {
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
