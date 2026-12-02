import { screen, within } from "@testing-library/react";
import { SubTabs } from "./SubTabs";
import { renderWithProviders } from "@/test/render";

function renderAt(route: string, variant: "band" | "page") {
  renderWithProviders(<SubTabs variant={variant} />, { route });
}

const links = (name: string) => within(screen.getByRole("navigation", { name })).getAllByRole("link");

describe.each(["band", "page"] as const)("SubTabs (%s)", (variant) => {
  it("lists the open tab's pages and marks the current one", () => {
    renderAt("/team/lineup?league=a&team=2&week=6&view=x", variant);

    expect(links("My team pages").map((l) => l.textContent)).toEqual(["Overview", "Lineup", "Weeks ahead", "Roster", "Since last look"]);
    const current = links("My team pages").filter((l) => l.getAttribute("aria-current") === "page");
    expect(current.map((l) => l.textContent)).toEqual(["Lineup"]);
    expect(screen.getByRole("link", { name: "Roster" })).toHaveAttribute("href", "/team/roster?league=a&team=2&week=6");
  });

  it("marks the page with a trailing slash", () => {
    renderAt("/moves/waivers/", variant);

    expect(screen.getByRole("link", { name: "Waivers" })).toHaveAttribute("aria-current", "page");
  });

  it("marks no page on a deeper path under a tab", () => {
    renderAt("/players/00-0033873", variant);
    expect(links("Players pages").filter((l) => l.hasAttribute("aria-current"))).toEqual([]);
  });

  it("renders nothing on a page outside the tabs", () => {
    renderAt("/ask", variant);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

describe("SubTabs looks", () => {
  it("draws chips on the band and an underlined row on the page", () => {
    renderAt("/", "band");
    expect(screen.getByRole("link", { name: "Overview" })).toHaveClass("rounded-full", "bg-chrome-accent", "text-forest");
    expect(screen.getByRole("link", { name: "Scores" })).not.toHaveClass("bg-chrome-accent");
  });

  it("underlines the current page on the page row, with 44 px targets", () => {
    renderAt("/scores", "page");
    const current = screen.getByRole("link", { name: "Scores" });
    expect(current).toHaveClass("border-forest", "font-semibold", "min-h-[44px]");
    expect(screen.getByRole("link", { name: "Overview" })).toHaveClass("border-transparent");
  });
});
