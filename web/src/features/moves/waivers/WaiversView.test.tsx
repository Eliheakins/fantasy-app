import { type RenderResult, render as rtlRender, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ApiState } from "@/api/envelope";
import { WaiversView } from "./WaiversView";
import { ready } from "@/test/fakeApi";
import { whoFor } from "@/lib/who";

/** Player names link to Explore, which needs a router. */
const render = (ui: ReactElement): RenderResult => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

const add = {
  gsis_id: "g1",
  full_name: "Jane Doe",
  position: "WR",
  drop_name: "Bob Low",
  delta_points: 12.34,
  playoff_delta: 0.05,
  title_delta: 0.004,
  se_title: 0.005,
  trending_adds: 900,
};
const base = {
  adds: ready([add]),
  weeks: { kind: "loading" } as ApiState<never[]>,
  stash: ready({ open_ir_slots: 0, rows: [] }),
  selected: null,
  onSelect: () => {},
  rank: "ros" as const,
  onRank: () => {},
  playoffWeeks: { first: 15, last: 17 },
  who: whoFor(null),
  sleeperLeagueId: null,
  pos: null,
  onShowAll: () => {},
  here: { pathname: "/moves/waivers", search: "" },
  stashFilter: "all" as const,
  onStashFilter: () => {},
};

describe("WaiversView", () => {
  it("shows adds with a grey ~ for a title change inside the error", () => {
    render(<WaiversView {...base} />);
    expect(screen.getAllByText("~0.4").length).toBeGreaterThan(0);
    expect(screen.getAllByText("+5.0 ▲").length).toBeGreaterThan(0);
  });
  it("makes the adds the page's key panel and names the title error once in the caption, not per row", () => {
    render(<WaiversView {...base} />);
    expect(screen.getByRole("region", { name: "Adds" })).toHaveClass("key-panel");
    expect(screen.getByText(/Title odds carry an error of up to ±0.5 pp\./)).toBeInTheDocument();
    expect(screen.queryByText(/Title error/)).toBeNull();
  });
  it("links the name to the player page", () => {
    render(<WaiversView {...base} />);
    expect(screen.getAllByRole("link", { name: "Jane Doe" })[0]).toHaveAttribute("href", "/players/g1");
  });
  it("selects a row", async () => {
    const onSelect = vi.fn();
    render(<WaiversView {...base} onSelect={onSelect} />);
    await userEvent.click(screen.getAllByRole("button", { name: "Details for Jane Doe" })[0]!);
    expect(onSelect).toHaveBeenCalledWith("g1");
  });
  it("scrolls to the chart on a click, not when the table mounts with a player already selected", async () => {
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { value: scroll, configurable: true });
    try {
      render(<WaiversView {...base} selected="g1" />);
      expect(scroll).not.toHaveBeenCalled();
      await userEvent.click(screen.getAllByRole("button", { name: "Details for Jane Doe" })[0]!);
      expect(scroll).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });
  it("shows the chart data table for a selected row", () => {
    render(<WaiversView {...base} selected="g1" weeks={ready([{ week: 8, projection: 11.2 }])} />);
    expect(screen.getByText("Jane Doe: next four weeks")).toBeInTheDocument();
    expect(screen.getByText("11.2")).toBeInTheDocument();
  });
  it("renders empty, running and missing-stage states", () => {
    render(<WaiversView {...base} adds={ready([])} />);
    expect(screen.getByText("No free agent adds expected points for your team.")).toBeInTheDocument();
  });
  it("shows elapsed time while the job runs", () => {
    render(<WaiversView {...base} adds={{ kind: "running", startedAt: new Date().toISOString() }} />);
    expect(screen.getByText(/Working/)).toBeInTheDocument();
  });

  it("links to the league in Sleeper only when the id is known", () => {
    const { unmount } = render(<WaiversView {...base} sleeperLeagueId="42" />);
    expect(screen.getByRole("link", { name: /Open league in Sleeper/ })).toHaveAttribute("href", "https://sleeper.com/leagues/42");
    unmount();
    render(<WaiversView {...base} />);
    expect(screen.queryByRole("link", { name: /Sleeper/ })).toBeNull();
  });

  describe("position filter", () => {
    const rows = ready([add, { ...add, gsis_id: "g2", full_name: "Rob Back", position: "RB" }]);
    it("shows only the chosen position and offers to show all", async () => {
      const onShowAll = vi.fn();
      render(<WaiversView {...base} adds={rows} pos="WR" onShowAll={onShowAll} />);
      expect(screen.getAllByText("Jane Doe").length).toBeGreaterThan(0);
      expect(screen.queryByText("Rob Back")).toBeNull();
      expect(screen.getByText(/Showing WR only/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Show all" }));
      expect(onShowAll).toHaveBeenCalled();
    });
    it("shows every add with no position", () => {
      render(<WaiversView {...base} adds={rows} />);
      expect(screen.getAllByText("Rob Back").length).toBeGreaterThan(0);
      expect(screen.queryByRole("button", { name: "Show all" })).toBeNull();
    });
    it("sends K and DEF to the streaming page, keeping the league", () => {
      render(<WaiversView {...base} adds={rows} pos="K" here={{ pathname: "/moves/waivers", search: "?league=a&pos=K" }} />);
      expect(screen.queryByText("Jane Doe")).toBeNull();
      expect(screen.getByRole("link", { name: /streaming/i })).toHaveAttribute("href", "/moves/streaming?league=a");
    });
  });

  describe("rank toggle", () => {
    const toggle = () => screen.getByRole("radiogroup", { name: "Rank adds by" });
    it("offers both modes and reports a change", async () => {
      const onRank = vi.fn();
      render(<WaiversView {...base} onRank={onRank} />);
      expect(within(toggle()).getByRole("radio", { name: "Rest of season" })).toBeChecked();
      await userEvent.click(within(toggle()).getByRole("radio", { name: "Playoff weeks" }));
      expect(onRank).toHaveBeenCalledWith("playoffs");
    });
    it("ignores a click on the chosen option (no empty value)", async () => {
      const onRank = vi.fn();
      render(<WaiversView {...base} onRank={onRank} />);
      await userEvent.click(within(toggle()).getByRole("radio", { name: "Rest of season" }));
      expect(onRank).not.toHaveBeenCalled();
    });
    it("announces the mode, weeks and count, and names the mode in the caption", () => {
      const { rerender } = render(<WaiversView {...base} rank="playoffs" />);
      expect(screen.getByText("Ranked by playoff weeks 15 to 17, 1 adds")).toHaveAttribute("role", "status");
      expect(screen.getByText(/over the league.s playoff weeks only/)).toBeInTheDocument();
      rerender(
        <MemoryRouter>
          <WaiversView {...base} />
        </MemoryRouter>,
      );
      expect(screen.getByText("Ranked by rest of season, 1 adds")).toBeInTheDocument();
    });
    it("keeps the status region mounted while adds load", () => {
      render(<WaiversView {...base} adds={{ kind: "loading" }} />);
      expect(screen.getByText("Ranked by rest of season")).toHaveAttribute("role", "status");
    });
  });
});

const injured = {
  gsis_id: "g9",
  full_name: "Hurt Back",
  position: "RB",
  status: "IR",
  owner: null,
  is_mine: false,
  ir_eligible: true,
  first_week: 12,
  playoff_points: 31.5,
};

describe("StashSection", () => {
  it("shows loading, error and empty states", () => {
    const { rerender } = render(<WaiversView {...base} stash={{ kind: "loading" }} />);
    expect(screen.getByRole("heading", { name: "Stash for playoffs" })).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <WaiversView {...base} stash={{ kind: "error", error: { message: "boom", code: "server" } } as ApiState<never>} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/boom/)).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <WaiversView {...base} />
      </MemoryRouter>,
    );
    expect(screen.getByText("No injured players worth stashing")).toBeInTheDocument();
  });
  it("lists rows with owner, status and first projected week", () => {
    const mine = {
      ...injured,
      gsis_id: "g8",
      full_name: "My Man",
      status: "Out",
      is_mine: true,
      owner: "Mine",
      ir_eligible: false,
      first_week: null,
    };
    render(<WaiversView {...base} stash={ready({ open_ir_slots: 0, rows: [injured, mine] })} />);
    const table = screen.getByRole("table", { name: "Injured players to stash" });
    expect(within(table).getByRole("link", { name: "Hurt Back" })).toHaveAttribute("href", "/players/g9");
    expect(within(table).getByText("Free agent")).toBeInTheDocument();
    expect(within(table).getByText("Yours")).toBeInTheDocument();
    expect(within(table).getByText("12")).toBeInTheDocument();
    expect(screen.getByText(/not a medical estimate/)).toBeInTheDocument();
  });
  it("shows the open IR callout as a note with a link to the section", () => {
    render(<WaiversView {...base} stash={ready({ open_ir_slots: 1, rows: [injured] })} />);
    const note = screen.getByRole("complementary", { name: "Open IR slot" });
    expect(within(note).getByRole("link")).toHaveAttribute("href", "#stash-for-playoffs");
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("hides the callout with no open slot or no eligible player", () => {
    const { rerender } = render(<WaiversView {...base} stash={ready({ open_ir_slots: 0, rows: [injured] })} />);
    expect(screen.queryByRole("complementary", { name: "Open IR slot" })).toBeNull();
    rerender(
      <MemoryRouter>
        <WaiversView {...base} stash={ready({ open_ir_slots: 2, rows: [{ ...injured, ir_eligible: false }] })} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("complementary", { name: "Open IR slot" })).toBeNull();
  });
});

describe("Stash filter", () => {
  const mine = { ...injured, gsis_id: "g8", full_name: "My Man", is_mine: true, owner: "Mine" };
  const stash = ready({ open_ir_slots: 0, rows: [injured, mine] });
  it("offers All, Free agents and Yours with counts, and shows only the chosen rows", () => {
    const { unmount } = render(<WaiversView {...base} stash={stash} stashFilter="mine" />);
    const group = screen.getByRole("radiogroup", { name: "Show" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((r) => r.textContent),
    ).toEqual(["All 2", "Free agents 1", "Yours 1"]);
    expect(within(group).getByRole("radio", { name: "Yours 1" })).toBeChecked();
    const table = screen.getByRole("table", { name: "Injured players to stash" });
    expect(within(table).queryByText("Hurt Back")).toBeNull();
    expect(within(table).getByText("My Man")).toBeInTheDocument();
    unmount();
    render(<WaiversView {...base} stash={stash} stashFilter="fa" />);
    expect(screen.getByText("Hurt Back")).toBeInTheDocument();
    expect(screen.queryByText("My Man")).toBeNull();
  });
  it("hands the choice to its page", async () => {
    const onStashFilter = vi.fn();
    render(<WaiversView {...base} stash={stash} onStashFilter={onStashFilter} />);
    await userEvent.click(screen.getByRole("radio", { name: "Free agents 1" }));
    expect(onStashFilter).toHaveBeenCalledWith("fa");
  });
  it("says when the chosen group is empty", () => {
    render(<WaiversView {...base} stash={ready({ open_ir_slots: 0, rows: [injured] })} stashFilter="mine" />);
    expect(screen.getByText("None of your injured players is worth stashing")).toBeInTheDocument();
  });

  it("in the playoffs drops the playoff odds column and the ranking toggle", () => {
    render(<WaiversView {...base} playoffs />);
    expect(screen.queryByRole("columnheader", { name: "Playoff odds change (% pts)" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Title odds change (% pts)" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Rank adds by" })).toBeNull();
  });
});
