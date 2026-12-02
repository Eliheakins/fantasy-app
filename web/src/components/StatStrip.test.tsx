import { render, screen, within } from "@testing-library/react";
import { StatStrip } from "./StatStrip";

const ITEMS = [
  { label: "Make playoffs", value: "44%", sub: "+6 pp this week" },
  { label: "Expected wins", value: "6.5" },
];

describe("StatStrip", () => {
  it("pairs each label with its value and sub-line in reading order", () => {
    render(<StatStrip items={ITEMS} />);
    const terms = screen.getAllByRole("term");
    expect(terms.map((t) => t.textContent)).toEqual(["Make playoffs", "Expected wins"]);
    const values = screen.getAllByRole("definition").map((d) => d.textContent);
    expect(values).toEqual(["44%", "+6 pp this week", "6.5"]);
  });

  it("groups each item so the strip can draw a rule between items", () => {
    const { container } = render(<StatStrip items={ITEMS} />);
    const strip = container.querySelector("dl")!;
    expect(strip).toHaveClass("stat-strip");
    expect(strip.children).toHaveLength(2);
    expect(within(strip.children[1] as HTMLElement).queryByText("+6 pp this week")).toBeNull();
  });
});
