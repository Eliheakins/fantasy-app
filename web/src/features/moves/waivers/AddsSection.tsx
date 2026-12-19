import { useRef } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { ExternalLink } from "@/components/ExternalLink";
import { RadioGroup } from "@/components/RadioGroup";
import { navSearch, type PageUrl } from "@/components/nav/links";
import { Section } from "@/components/Section";
import { compactLinkClass } from "@/components/ui/styles";
import { sleeperLeagueUrl } from "@/lib/sleeper";
import type { Who } from "@/lib/who";
import { AddsTable } from "./AddsTable";
import {
  ADDS_CAPTION,
  ADDS_CAPTION_PLAYOFFS,
  ADDS_METHOD,
  isStreamPos,
  noAddsText,
  type PlayerWeekRow,
  type PlayoffWeeks,
  type Pos,
  playoffLabel,
  type Rank,
  titleErrorNote,
  type WaiverRow,
} from "./logic";
import { PlayerWeeksChart } from "./PlayerWeeksChart";

const RANKS: { key: Rank; label: string }[] = [
  { key: "ros", label: "Rest of season" },
  { key: "playoffs", label: "Playoff weeks" },
];

const CHART_HINT = "Select a player to see projected points for the next four weeks.";
const STREAMING_PATH = "/moves/streaming";

export type AddsProps = {
  adds: ApiState<WaiverRow[]>;
  weeks: ApiState<PlayerWeekRow[]>;
  selected: string | null;
  onSelect: (gsisId: string) => void;
  who: Who;
  /** The selected league's Sleeper id; no link when null. */
  sleeperLeagueId: string | null;
  rank: Rank;
  onRank: (rank: Rank) => void;
  playoffWeeks: PlayoffWeeks;
  /** Show only this position's adds (`?pos=`). */
  pos: Pos | null;
  onShowAll: () => void;
  /** The page's URL, for the link to the streaming page. */
  here: PageUrl;
  /** My playoffs have started: rest of season is the playoff weeks, and the playoff odds no longer move. */
  playoffs?: boolean;
};

function NoAdds({ pos, who, here }: Pick<AddsProps, "pos" | "who" | "here">) {
  return (
    <p className="py-6 text-muted">
      {noAddsText(pos, who.name)}
      {pos !== null && isStreamPos(pos) && (
        <Link to={{ pathname: STREAMING_PATH, search: navSearch(STREAMING_PATH, here.search, here.pathname) }} className={compactLinkClass}>
          See streaming picks
        </Link>
      )}
    </p>
  );
}

/** The adds table and, beside it from xl up, the selected player's next four weeks. */
function AddsBody({
  rows,
  weeks,
  selected,
  onSelect,
  playoffs,
}: Pick<AddsProps, "weeks" | "selected" | "onSelect" | "playoffs"> & { rows: WaiverRow[] }) {
  const chartRef = useRef<HTMLDivElement>(null);
  // On a phone the chart sits below the cards, so bring it into view when a player is picked (on the click only: a
  // remounted table must not jump the page). flushSync renders the chart first, so it scrolls to its real size.
  const pick = (gsisId: string) => {
    flushSync(() => onSelect(gsisId));
    chartRef.current?.scrollIntoView?.({ block: "nearest" });
  };
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start xl:gap-6">
      <AddsTable rows={rows} selected={selected} onSelect={pick} playoffs={playoffs} />
      <div ref={chartRef} className="mt-4 xl:sticky xl:top-[calc(var(--chrome-h)+1rem)] xl:mt-0">
        {selected === null ? (
          <p className="hidden text-caption text-muted xl:block">{CHART_HINT}</p>
        ) : (
          <ApiBoundary state={weeks}>
            {(w) => <PlayerWeeksChart name={rows.find((r) => r.gsis_id === selected)?.full_name ?? ""} weeks={w} />}
          </ApiBoundary>
        )}
      </div>
    </div>
  );
}

/** The page's key panel: the ranked adds with the rank toggle, the position filter and the selected player's chart. */
export function AddsSection(props: AddsProps) {
  const { adds, rank, onRank, playoffWeeks, pos, onShowAll, sleeperLeagueId, playoffs } = props;
  const mode = rank === "playoffs" ? playoffLabel(playoffWeeks) : "rest of season";
  const count = adds.kind === "ready" ? `, ${adds.data.length} adds` : "";
  const errorNote = adds.kind === "ready" ? titleErrorNote(adds.data) : "";
  const caption = `${rank === "playoffs" ? ADDS_CAPTION_PLAYOFFS : ADDS_CAPTION}${errorNote ? ` ${errorNote}` : ""}`;
  return (
    <Section variant="key" title="Adds" caption={caption} howCalculated={ADDS_METHOD}>
      {!playoffs && <RadioGroup look="capsule" label="Rank adds by" options={RANKS} value={rank} onChange={onRank} className="mb-3" />}
      <p role="status" className="sr-only">{`Ranked by ${mode}${count}`}</p>
      {pos !== null && (
        <p className="mb-3 text-body">
          Showing {pos} only,{" "}
          <button type="button" onClick={onShowAll} className={compactLinkClass}>
            Show all
          </button>
        </p>
      )}
      {sleeperLeagueId && <ExternalLink href={sleeperLeagueUrl(sleeperLeagueId)}>Open league in Sleeper</ExternalLink>}
      <ApiBoundary state={adds}>
        {(all) => {
          const rows = pos === null ? all : all.filter((r) => r.position === pos); // K and DEF are never adds
          return rows.length === 0 ? <NoAdds {...props} /> : <AddsBody {...props} rows={rows} />;
        }}
      </ApiBoundary>
    </Section>
  );
}
