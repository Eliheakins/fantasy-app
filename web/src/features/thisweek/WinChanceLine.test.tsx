import { render, screen } from "@testing-library/react";
import { neededLine } from "./gameDayText";
import { WinChanceLine } from "./WinChanceLine";

const point = (run_at: string, win_prob: number, my_points: number) => ({
  league_id: "L1",
  run_at,
  week: 9,
  roster_id: 1,
  win_prob,
  my_points,
  opp_points: 20,
  my_projected: 110,
  opp_projected: 100,
  my_left: 3,
  opp_left: 4,
});
const history = [point("2026-11-08T17:10:00Z", 0.55, 10), point("2026-11-08T17:20:00Z", 0.62, 18)];

describe("points needed in words", () => {
  const base = {
    my_team: "Mine",
    opp_team: "Theirs",
    my_points: 100,
    opp_points: 90,
    opp_projected: 95,
    my_left: 2,
    opp_left: 2,
    points_needed: -5,
  };
  it("reports a finished loss, win and tie plainly", () => {
    const done = { my_left: 0, opp_left: 0 };
    expect(neededLine({ ...base, ...done, my_points: 148.5, opp_points: 160, points_needed: 11.5 })).toBe("Final: lost 148.5 to 160.0.");
    expect(neededLine({ ...base, ...done, my_points: 150.4, opp_points: 130, points_needed: -20.4 })).toBe("Final: won by 20.4.");
    expect(neededLine({ ...base, ...done, my_points: 120, opp_points: 120, points_needed: 0 })).toBe("Final: tied at 120.0.");
  });
  it("says so when I am already past their projection, instead of a negative need", () => {
    expect(neededLine(base)).toBe("You are already 5.0 past Theirs' projected final of 95.0.");
  });
  it("says the points cannot come when I have nobody left but they are still playing", () => {
    expect(neededLine({ ...base, my_left: 0, points_needed: 11.5 })).toMatch(/No players left.*11\.5 points that can't come/);
  });
  it("gives the need and the players left otherwise", () => {
    expect(neededLine({ ...base, points_needed: 12 })).toBe("To reach Theirs' projected final you need 12.0 points from 2 players left.");
  });
});

describe("WinChanceLine", () => {
  it("gives the chart a text equivalent with numbers and one row per tick, plus now", () => {
    render(<WinChanceLine history={history} now={{ at: "2026-11-08T17:30:00Z", win_prob: 0.7 }} />);
    expect(screen.getByRole("img", { name: /from 55% to 70%, 3 updates/ })).toBeInTheDocument();
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(4); // header + two ticks + now
    expect(rows[3]).toHaveTextContent("(now)");
    expect(rows[3]).toHaveTextContent("70%");
    expect(rows[1]).toHaveTextContent(/Sun/);
  });

  it("does not add a now point that repeats the last tick", () => {
    render(<WinChanceLine history={history} now={{ at: history[1]!.run_at, win_prob: 0.62 }} />);
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("says there is no history yet with fewer than two points", () => {
    render(<WinChanceLine history={history.slice(0, 1)} />);
    expect(screen.getByText(/builds as the day goes on/)).toBeInTheDocument();
  });
});
