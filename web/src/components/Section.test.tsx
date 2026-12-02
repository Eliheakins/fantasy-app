import { render, screen } from "@testing-library/react";
import { Section } from "./Section";

describe("Section variants", () => {
  it("renders an open page part by default, without the key panel", () => {
    render(<Section title="Adds">body</Section>);
    const region = screen.getByRole("region", { name: "Adds" });
    expect(region).toHaveClass("page-part");
    expect(region).not.toHaveClass("key-panel");
  });

  it("renders the green key panel for the key variant", () => {
    render(
      <Section title="Your move" variant="key">
        body
      </Section>,
    );
    expect(screen.getByRole("region", { name: "Your move" })).toHaveClass("page-part", "key-panel");
  });
});

describe("Section action slot", () => {
  it("puts the action on the heading row, after the heading", () => {
    render(
      <Section title="Adds" caption="Best pickups" action={<a href="/moves">All adds</a>}>
        body
      </Section>,
    );
    const heading = screen.getByRole("heading", { name: "Adds" });
    const link = screen.getByRole("link", { name: "All adds" });
    const headingRow = screen.getByRole("region", { name: "Adds" }).firstElementChild;
    expect(headingRow).toContainElement(heading);
    expect(headingRow).toContainElement(link);
    expect(heading.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the method toggle beside the action", () => {
    render(
      <Section title="Adds" action={<a href="/moves">All adds</a>} howCalculated="Method text">
        body
      </Section>,
    );
    const toggle = screen.getByRole("button", { name: "How this is calculated" });
    expect(toggle.parentElement).toContainElement(screen.getByRole("link", { name: "All adds" }));
  });
});
