import type { League } from "@/api/types";
import { row } from "@/lib/scoreboardFixtures";
import { myMatchupScore, teamLine } from "./logic";

const league = {
  team_name: "Lisan",
  wins: 4,
  losses: 2,
  ties: 0,
  record: "4-2",
  points_for: 854.72,
  current_week: 7,
} as League;
describe("home logic", () => {
  it("builds the team line with fallbacks", () => {
    expect(teamLine(league)).toBe("Lisan · 4-2 · 854.7 points for");
    expect(teamLine({ ...league, team_name: null, wins: null, points_for: null })).toBe("no record yet · no points yet");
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
