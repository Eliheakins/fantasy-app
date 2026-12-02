import { render, screen } from "@testing-library/react";
import type { ApiState } from "@/api/envelope";
import type { StreamerRow } from "./logic";
import { StreamerTable } from "./StreamerTable";

const jets: StreamerRow = { unit: "DEF", name: "Jets", team: "NYJ", is_mine: true, this_week: 8, next_three: 20, playoff_points: 24 };

describe("StreamerTable", () => {
  it("is a section with the units, mine marked in text as well as highlighted", () => {
    render(<StreamerTable label="Defenses" state={{ kind: "ready", data: [jets] }} mineMarker="(yours)" />);
    expect(screen.getByRole("region", { name: "Defenses" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Defense" })).toBeInTheDocument();
    const cell = screen.getByRole("rowheader", { name: "Jets (yours)" });
    expect(cell.closest("tr")).toHaveClass("mine-row");
    expect(screen.getByText("20.0")).toBeInTheDocument();
  });
  it("asks for the streaming stage when it has not run", () => {
    render(<StreamerTable label="Kickers" state={{ kind: "no_data", message: "x" } as ApiState<StreamerRow[]>} mineMarker="(yours)" />);
    expect(screen.getByText("Run the streaming stage to see this.")).toBeInTheDocument();
  });
});
