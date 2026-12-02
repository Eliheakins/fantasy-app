import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router";
import { AskBox, AskLink } from "./AskBox";
import { renderWithProviders } from "@/test/render";

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function renderAt(route: string) {
  renderWithProviders(
    <>
      <AskBox />
      <AskLink />
      <Where />
    </>,
    { route },
  );
}

const askButton = () => screen.getByRole("button", { name: "Ask…" });

describe("AskBox", () => {
  it("has the inline field for wide screens and an Ask… button for medium ones", () => {
    renderAt("/team");

    expect(screen.getByRole("textbox", { name: "Ask a question" }).closest("form")?.parentElement).toHaveClass(
      "hidden",
      "min-[1200px]:flex",
    );
    expect(askButton().parentElement).toHaveClass("hidden", "md:max-[1199px]:block");
  });

  it("opens the same field from the Ask… button, focused, and asks from it", async () => {
    renderAt("/team/lineup?league=a&team=2&view=x");

    await userEvent.click(askButton());
    const field = within(await screen.findByRole("dialog", { name: "Ask" })).getByRole("textbox", { name: "Ask a question" });
    await waitFor(() => expect(field).toHaveFocus());
    await userEvent.type(field, "who wins{Enter}");

    const where = new URL(screen.getByTestId("where").textContent ?? "", "http://x");
    expect(where.pathname).toBe("/ask");
    expect(where.searchParams.get("q")).toBe("who wins");
    expect(where.searchParams.get("team")).toBe("2");
    expect(where.searchParams.has("view")).toBe(false);
  });

  it("closes the field on Escape and returns focus to the button", async () => {
    renderAt("/team");

    await userEvent.click(askButton());
    await screen.findByRole("dialog", { name: "Ask" });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(askButton()).toHaveFocus();
  });

  it("has an Ask icon link for phones, carrying league, team and week", () => {
    renderAt("/team/lineup?league=a&team=2&week=3&view=x");

    expect(screen.getByRole("link", { name: "Ask" })).toHaveAttribute("href", "/ask?league=a&team=2&week=3");
  });

  it("is hidden on /ask itself", () => {
    renderAt("/ask");

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
