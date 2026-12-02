import { render, screen } from "@testing-library/react";
import { Pair } from "./Pair";
import { Section } from "./Section";

describe("Pair", () => {
  it("holds two sections side by side as one page part", () => {
    render(
      <Pair>
        <Section title="Left">a</Section>
        <Section title="Right">b</Section>
      </Pair>,
    );
    const left = screen.getByRole("region", { name: "Left" });
    const pair = left.parentElement!;
    expect(pair).toHaveClass("page-part", "page-pair");
    expect(pair).toContainElement(screen.getByRole("region", { name: "Right" }));
    expect(pair.children).toHaveLength(2);
  });
});
