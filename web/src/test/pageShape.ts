import { screen } from "@testing-library/react";
import { expect } from "vitest";

/** A chart's table fallback (`DataTableFallback`) is the one disclosure a page may keep; "How this is calculated" is a button. */
const isTableFallback = (d: Element): boolean => d.querySelector(":scope > table") !== null;

/**
 * The page rules every page shares: exactly one h1, at most one key panel, the named h2 sections in this order (other
 * h2s may sit between them), and no <details> other than table fallbacks.
 */
export function expectPageShape(container: HTMLElement, sections: readonly string[]): void {
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(container.querySelectorAll(".key-panel").length).toBeLessThanOrEqual(1);
  const h2s = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent ?? "");
  expect(h2s.filter((t) => sections.includes(t))).toEqual(sections);
  expect([...container.querySelectorAll("details")].filter((d) => !isTableFallback(d))).toEqual([]);
}
