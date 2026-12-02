import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { type Column, ResponsiveTable } from "./ResponsiveTable";

type Row = { name: string; pts: number; team: string; note: string };
const COLUMNS: Column<Row>[] = [
  { label: "Player", render: (r) => r.name, role: "primary" },
  { label: "Points", render: (r) => r.pts, numeric: true },
  { label: "Team", render: (r) => r.team },
  { label: "Note", render: (r) => r.note },
];
const ROWS: Row[] = [
  { name: "Ann", pts: 12.5, team: "BUF", note: "hamstring" },
  { name: "Bo", pts: 8, team: "KC", note: "healthy" },
];
const table = (columns: readonly Column<Row>[] = COLUMNS) => (
  <ResponsiveTable caption="Players" columns={columns} rows={ROWS} rowKey={(r) => r.name} isStrong={(r) => r.name === "Bo"} />
);

function stubWidth(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches, addEventListener: () => {}, removeEventListener: () => {} }));
}

describe("ResponsiveTable", () => {
  it("renders a table with a row header and right-aligned numbers when wide", () => {
    stubWidth(true);
    render(table());
    expect(screen.getByRole("rowheader", { name: "Ann" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "12.5" })).toHaveClass("text-right", "tabular-nums");
    expect(screen.getByRole("rowheader", { name: "Bo" }).closest("tr")).toHaveClass("mine-row");
  });

  it("stacks rows with the first column as title and every other value labelled when narrow", () => {
    stubWidth(false);
    const { container } = render(table());
    expect(screen.queryByRole("table")).toBeNull();
    const rows = within(screen.getByRole("list", { name: "Players" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    const first = rows[0]!;
    expect(first.firstElementChild).toHaveTextContent("Ann");
    expect(
      within(first)
        .getAllByRole("term")
        .map((t) => t.textContent),
    ).toEqual(["Points", "Team", "Note"]);
    expect(
      within(first)
        .getAllByRole("definition")
        .map((d) => d.textContent),
    ).toEqual(["12.5", "BUF", "hamstring"]);
    expect(rows[1]).toHaveClass("mine-row");
    expect(container.querySelector("details")).toBeNull();
  });

  it("keeps a table of three columns or fewer on a phone", () => {
    stubWidth(false);
    render(table(COLUMNS.slice(0, 3)));
    expect(screen.getByRole("table", { name: "Players" })).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
