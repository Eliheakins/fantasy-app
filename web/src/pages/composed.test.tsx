import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import Home from "./Home";

vi.mock("@/features/thisweek/leagues/LeagueSummary", async () => ({
  LeagueSummaries: (await import("@/test/stubPage")).stubSection("leagues"),
}));
vi.mock("@/features/thisweek/ThisWeekBoard", async () => ({ ThisWeekBoard: (await import("@/test/stubPage")).stubSection("board") }));

describe("composed pages", () => {
  it("Home has exactly one h1, the question", () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "What should I do this week?" })).toBeInTheDocument();
  });
});
