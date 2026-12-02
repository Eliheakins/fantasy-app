import { useState } from "react";
import type { ApiState } from "@/api/envelope";
import { useEnvelopeQuery } from "@/api/useEnvelope";
import type { PageUrl } from "@/components/layout/navLinks";
import { Pair } from "@/components/Pair";
import { useLeague, useLeagueApi, useLeagueRow } from "@/lib/league";
import { useWho, whoFor } from "@/lib/who";
import { type AddsProps, AddsSection } from "./AddsSection";
import { type Pos, playoffWeeksOf, type Rank, type StashData, type StashFilter } from "./logic";
import { OpenIrCallout, StashSection } from "./StashSection";
import { StreamerTable } from "./StreamerTable";

type Needed = "adds" | "weeks" | "selected" | "onSelect";
/** The data and the selection are required; every setting has a default, so tests pass only what they vary. */
type ViewProps = Pick<AddsProps, Needed> &
  Partial<Omit<AddsProps, Needed>> & {
    stash: ApiState<StashData>;
    stashFilter?: StashFilter;
    onStashFilter?: (next: StashFilter) => void;
  };

const NOWHERE: PageUrl = { pathname: "/moves/waivers", search: "" };

/** Presentational: the open IR note, the adds (the key panel), then the injured players to stash. */
export function WaiversView({
  stash,
  stashFilter = "all",
  onStashFilter = () => {},
  who = whoFor(null),
  sleeperLeagueId = null,
  rank = "ros",
  onRank = () => {},
  playoffWeeks = null,
  pos = null,
  onShowAll = () => {},
  here = NOWHERE,
  ...adds
}: ViewProps) {
  return (
    <>
      {stash.kind === "ready" && <OpenIrCallout data={stash.data} />}
      <div>
        <AddsSection
          {...adds}
          who={who}
          sleeperLeagueId={sleeperLeagueId}
          rank={rank}
          onRank={onRank}
          playoffWeeks={playoffWeeks}
          pos={pos}
          onShowAll={onShowAll}
          here={here}
        />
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

export function WaiversContent(params: WaiverParams) {
  const { league } = useLeague();
  const row = useLeagueRow();
  const who = useWho();
  const [selection, setSelection] = useState<{ league: string | null; id: string } | null>(null);
  // A pick belongs to the league it was made in.
  const selected = selection && selection.league === league ? selection.id : null;
  const adds = useLeagueApi("/api/leagues/{league}/waivers", params.rank === "playoffs" ? { horizon: "playoffs" } : undefined);
  const stash = useLeagueApi("/api/leagues/{league}/stash");
  const weeks = useEnvelopeQuery(
    "/api/leagues/{league}/player-weeks",
    league && selected ? { path: { league }, query: { gsis_id: selected, n: 4 } } : null,
  );
  return (
    <WaiversView
      {...params}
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

/** Defenses and kickers to stream, side by side; mine highlighted and marked. */
export function StreamingContent() {
  const def = useLeagueApi("/api/leagues/{league}/streamers", { kind: "DEF" });
  const kickers = useLeagueApi("/api/leagues/{league}/streamers", { kind: "K" });
  const mineMarker = useWho().name ? "(theirs)" : "(yours)";
  return (
    <Pair>
      <StreamerTable label="Defenses" state={def} mineMarker={mineMarker} />
      <StreamerTable label="Kickers" state={kickers} mineMarker={mineMarker} />
    </Pair>
  );
}
