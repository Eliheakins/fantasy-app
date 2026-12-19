import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import type { ScoreboardRow } from "@/lib/scoreboard";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/viz";
import { type MatchupBar, type MatchupBars as BarsData, matchupBars } from "./bars";

const CAPTION: Record<ScoreboardRow["status"], string> = {
  Final: "Final score.",
  Live: "Points so far, with the projected rest lighter.",
  "Not started": "Projected points.",
};

const pct = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;

function Bar({ bar }: { bar: MatchupBar }) {
  const fill = bar.mine ? "bg-forest" : "bg-chart-other";
  return (
    <li className="grid grid-cols-[96px_minmax(0,1fr)_48px] items-center gap-2.5 md:grid-cols-[140px_minmax(0,1fr)_64px] md:gap-3.5">
      <span className={cn("truncate", bar.mine && "font-semibold")}>{bar.mine ? "You" : bar.name}</span>
      <span role="img" aria-label={bar.spoken} className="flex h-3.5 overflow-hidden rounded-sm bg-track">
        <span className={fill} style={{ width: pct(bar.scoredFraction) }} />
        <span className={cn(fill, "opacity-35")} style={{ width: pct(bar.restFraction) }} />
      </span>
      <b className="text-right font-semibold tabular-nums">{formatNumber(bar.value)}</b>
    </li>
  );
}

function Bars({ bars, none }: { bars: BarsData | null; none: string }) {
  if (bars === null) return <p className="text-body text-muted">{none}</p>;
  return (
    <ul className="space-y-2.5">
      {bars.bars.map((b) => (
        <Bar key={b.mine ? "mine" : "opponent"} bar={b} />
      ))}
    </ul>
  );
}

/** "This week": my matchup as one bar per team on one scale; final points, points so far plus the projected rest, or projections. */
export function MatchupBars({ board, none = "No matchup this week." }: { board: ApiState<ScoreboardRow[]>; none?: string }) {
  const bars = board.kind === "ready" ? matchupBars(board.data) : null;
  return (
    <Section title="This week" caption={bars ? CAPTION[bars.status] : undefined}>
      <ApiBoundary state={board}>{() => <Bars bars={bars} none={none} />}</ApiBoundary>
    </Section>
  );
}
