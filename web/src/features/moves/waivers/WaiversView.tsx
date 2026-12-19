import { useState } from "react";
import type { ApiState } from "@/api/envelope";
import { useEnvelopeQuery } from "@/api/useEnvelope";
import type { PageUrl } from "@/components/nav/links";
import { doneMessage, phaseOf, usePhaseRow } from "@/features/effects/phase";
import { useLeague, useLeagueApi, useLeagueRow } from "@/lib/league";
import { useWho } from "@/lib/who";
import { type AddsProps, AddsSection } from "./AddsSection";
import { type Pos, playoffWeeksOf, type Rank, type StashData, type StashFilter } from "./logic";
import { OpenIrCallout, StashSection } from "./StashSection";

type ViewProps = AddsProps & {
  stash: ApiState<StashData>;
  stashFilter: StashFilter;
  onStashFilter: (next: StashFilter) => void;
};

/** Presentational: the open IR note, the adds (the key panel), then the injured players to stash. */
export function WaiversView({ stash, stashFilter, onStashFilter, ...adds }: ViewProps) {
  return (
    <>
      {stash.kind === "ready" && <OpenIrCallout data={stash.data} />}
      <div>
        <AddsSection {...adds} />
        <StashSection state={stash} filter={stashFilter} onFilter={onStashFilter} />
      </div>
    </>
  );
}

/** What the Waivers page keeps in its URL: the adds ranking (`?rank=`), position (`?pos=`) and stash filter (`?stash=`). */
export type WaiverParams = {
  rank: Rank;
  onRank: (next: Rank) => void;
  pos: Pos | null;
  onShowAll: () => void;
  stashFilter: StashFilter;
  onStashFilter: (next: StashFilter) => void;
  here: PageUrl;
};

/** The Waivers page body. Once my team is out or the season is over, one line, and no waivers job is started. */
export function WaiversContent(params: WaiverParams) {
  const phaseRow = usePhaseRow();
  const phase = phaseOf(phaseRow);
  const done = doneMessage(phase, phaseRow?.playoff_label);
  if (done) return <p className="page-part text-body">{done}</p>;
  return <LiveWaivers {...params} playoffs={phase !== "season"} />;
}

function LiveWaivers({ playoffs, ...params }: WaiverParams & { playoffs: boolean }) {
  const { league } = useLeague();
  const row = useLeagueRow();
  const who = useWho();
  const [selection, setSelection] = useState<{ league: string | null; id: string } | null>(null);
  // A pick belongs to the league it was made in.
  const selected = selection && selection.league === league ? selection.id : null;
  // in the playoffs the rest of the season is the playoff weeks, so there is one ranking
  const rank = playoffs ? "ros" : params.rank;
  const adds = useLeagueApi("/api/leagues/{league}/waivers", rank === "playoffs" ? { horizon: "playoffs" } : undefined);
  const stash = useLeagueApi("/api/leagues/{league}/stash");
  const weeks = useEnvelopeQuery(
    "/api/leagues/{league}/player-weeks",
    league && selected ? { path: { league }, query: { gsis_id: selected, n: 4 } } : null,
  );
  return (
    <WaiversView
      {...params}
      rank={rank}
      playoffs={playoffs}
      adds={adds}
      weeks={weeks}
      stash={stash}
      selected={selected}
      onSelect={(id) => setSelection({ league, id })}
      who={who}
      sleeperLeagueId={row?.league_id || null}
      playoffWeeks={playoffWeeksOf(row)}
    />
  );
}
