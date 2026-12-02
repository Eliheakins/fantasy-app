import type { ApiState } from "@/api/envelope";
import { usePostEnvelope } from "@/api/useEnvelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { type Column, ResponsiveTable } from "@/components/ResponsiveTable";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import { useLeagueApi } from "@/lib/league";
import { FailureNotice } from "./FailureNotice";
import { FoundTradesTable, oddsChange } from "./FindTrades";
import type { StoredIdea } from "./types";
import { useKeptState } from "./useKeptState";
import { useTradeScope } from "./useTradeScope";
import { count } from "@/lib/text";

const CAPTION =
  "Find new trades looks for one or two players each way that fill a position where each team is thin. A run takes up to a minute and the result is kept if you leave this page.";

const HOW_TO_READ = (
  <div className="space-y-2">
    <p>
      Trades are one or two players each way, using players the other side can spare, best need fit first. pp is percentage points: +1.2
      means the chance went from, say, 40.0% to 41.2%.
    </p>
    <p>
      "win-win" raises both teams' playoff plus title odds. "need swap" costs a side up to one point of those odds for a need filled, so one
      side may give up a little to fix a hole.
    </p>
    <p>
      A side left with an open roster spot is compared with itself after its own best waiver move. The title odds error is the simulation
      error of the title change.
    </p>
    <p>
      Market value sums FantasyCalc values for each side and says only which side the market favors. It ignores the premium paid to turn two
      players into one. Managers accept trades based on how they value players, which is not modeled, so nothing here says a partner will
      accept.
    </p>
  </div>
);

const STORED_COLUMNS: readonly Column<StoredIdea>[] = [
  { label: "With", role: "primary", render: (r) => r.partner ?? "–" },
  { label: "You give", render: (r) => r.give },
  { label: "You get", render: (r) => r.get },
  { label: "Your playoff odds (pp)", numeric: true, render: (r) => oddsChange(r.playoff_delta) },
  { label: "Your title odds (pp)", numeric: true, render: (r) => oddsChange(r.title_delta) },
];

/** The trade ideas the last refresh saved, until a search here replaces them. */
function StoredIdeasTable({ state }: { state: ApiState<StoredIdea[]> }) {
  return (
    <ApiBoundary state={state}>
      {(rows) =>
        rows.length === 0 ? (
          <p className="measure py-2 text-muted">No saved trade ideas. Find new trades to search now.</p>
        ) : (
          <ResponsiveTable
            caption="Saved trade ideas, with the change in your odds in percentage points"
            columns={STORED_COLUMNS}
            rows={rows}
            rowKey={(r) => `${r.give_ids.join("+")}|${r.get_ids.join("+")}`}
          />
        )
      }
    </ApiBoundary>
  );
}

/** The always-mounted status line for the search, so its start and result are announced. */
function searchStatus(requested: boolean, running: boolean, state: ApiState<readonly unknown[]> | null): string {
  if (!requested || state === null) return "";
  if (running) return "Searching for trades.";
  if (state.kind === "ready") return `Search done: ${count(state.data.length, "trade", "trades")} found.`;
  if (state.kind === "error") return "The search failed.";
  if (state.kind === "no_data") return "The search has nothing to show.";
  return "";
}

type SectionProps = {
  league: string;
  /** League plus viewed team: a search's result belongs to one team. */
  scope?: string;
  /** The trade ideas the last refresh saved. */
  stored: ApiState<StoredIdea[]>;
};

/** Trade ideas: the saved ones, or the result of a new search, which the button in the heading row runs. */
export function TradeIdeasSection({ league, scope = league, stored }: SectionProps) {
  const [requested, setRequested] = useKeptState<boolean>(["finder-requested", scope], false);
  const { state, refetch } = usePostEnvelope(
    ["find-trades", scope],
    "/api/leagues/{league}/trades/find",
    requested ? { params: { path: { league } } } : null,
  );
  const running = state?.kind === "running" || (requested && state?.kind === "loading");
  const find = () => {
    if (running) return;
    if (requested) refetch();
    else setRequested(true);
  };
  // aria-disabled, not disabled: a native disabled button drops focus to the page while the search runs
  const action = (
    <Button aria-disabled={running} aria-busy={running} onClick={find} className="aria-disabled:cursor-progress">
      {running ? "Searching…" : state?.kind === "ready" ? "Find trades again" : "Find new trades"}
    </Button>
  );
  const body =
    !requested || !state ? (
      <StoredIdeasTable state={stored} />
    ) : state.kind === "error" ? (
      <FailureNotice error={state.error} onRetry={refetch} />
    ) : (
      <ApiBoundary state={state}>{(rows) => <FoundTradesTable rows={rows} />}</ApiBoundary>
    );
  return (
    <Section
      title="Trade ideas"
      caption={`${requested ? "From your search here." : "Saved from the last refresh."} ${CAPTION}`}
      action={action}
      howCalculated={HOW_TO_READ}
    >
      <p role="status" className="sr-only">
        {searchStatus(requested, running, state)}
      </p>
      {body}
    </Section>
  );
}

/** The Trades page's ideas for the selected league and viewed team. */
export function TradeIdeas() {
  const { league, scope } = useTradeScope();
  const digest = useLeagueApi("/api/leagues/{league}/digest");
  if (league === null) return null;
  const stored: ApiState<StoredIdea[]> =
    digest.kind === "ready" ? { ...digest, data: digest.data.trades.filter((r) => r.kind === "trade") } : digest;
  return <TradeIdeasSection key={scope} league={league} scope={scope} stored={stored} />;
}
