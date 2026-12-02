import { useEffect, useRef } from "react";
import { Link } from "react-router";
import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { ExternalLink } from "@/components/ExternalLink";
import { navSearch, type PageUrl } from "@/components/layout/navLinks";
import { Section } from "@/components/Section";
import { linkButtonClass } from "@/components/ui/styles";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { sleeperLeagueUrl } from "@/lib/sleeper";
import { cn } from "@/lib/utils";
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

const RANKS: { value: Rank; label: string }[] = [
  { value: "ros", label: "Rest of season" },
  { value: "playoffs", label: "Playoff weeks" },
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
};

function NoAdds({ pos, who, here }: Pick<AddsProps, "pos" | "who" | "here">) {
  return (
    <p className="py-6 text-muted">
      {noAddsText(pos, who.name)}
      {pos !== null && isStreamPos(pos) && (
        <Link
          to={{ pathname: STREAMING_PATH, search: navSearch(STREAMING_PATH, here.search, here.pathname) }}
          className={cn(linkButtonClass, "underline-offset-2 lg:min-h-0")}
        >
          See streaming picks
        </Link>
      )}
    </p>
  );
}

/** The adds table and, beside it from xl up, the selected player's next four weeks. */
function AddsBody({ rows, weeks, selected, onSelect }: Pick<AddsProps, "weeks" | "selected" | "onSelect"> & { rows: WaiverRow[] }) {
  const chartRef = useRef<HTMLDivElement>(null);
  // On a phone the chart sits below the cards, so bring it into view when a player is picked.
  useEffect(() => {
    if (selected !== null) chartRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [selected]);
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start xl:gap-6">
      <AddsTable rows={rows} selected={selected} onSelect={onSelect} />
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
  const { adds, rank, onRank, playoffWeeks, pos, onShowAll, sleeperLeagueId } = props;
  const mode = rank === "playoffs" ? playoffLabel(playoffWeeks) : "rest of season";
  const count = adds.kind === "ready" ? `, ${adds.data.length} adds` : "";
  const errorNote = adds.kind === "ready" ? titleErrorNote(adds.data) : "";
  const caption = `${rank === "playoffs" ? ADDS_CAPTION_PLAYOFFS : ADDS_CAPTION}${errorNote ? ` ${errorNote}` : ""}`;
  return (
    <Section variant="key" title="Adds" caption={caption} howCalculated={ADDS_METHOD}>
      <ToggleGroup
        type="single"
        aria-label="Rank adds by"
        value={rank}
        onValueChange={(v) => v && onRank(v as Rank)}
        className="mb-3 w-full justify-start [&>*]:flex-1 md:w-auto md:[&>*]:flex-none"
      >
        {RANKS.map((r) => (
          <ToggleGroupItem key={r.value} value={r.value}>
            {r.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p role="status" className="sr-only">{`Ranked by ${mode}${count}`}</p>
      {pos !== null && (
        <p className="mb-3 text-body">
          Showing {pos} only,{" "}
          <button type="button" onClick={onShowAll} className="min-h-[44px] underline underline-offset-2 lg:min-h-0">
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
