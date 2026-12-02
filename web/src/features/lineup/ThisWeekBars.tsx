import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import type { ScoreboardRow } from "@/lib/scoreboard";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/viz";
import { type MatchupBar, type MatchupBars, matchupBars } from "./bars";

const CAPTION: Record<ScoreboardRow["status"], string> = {
  Final: "Final score.",
  Live: "Points so far, with the projected rest lighter.",
  "Not started": "Projected points.",
};

const pct = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;

function spoken(b: MatchupBar, status: ScoreboardRow["status"]): string {
  if (status === "Final") return `${b.name}: ${formatNumber(b.value)} points`;
  if (status === "Live") return `${b.name}: ${formatNumber(b.scored)} so far, ${formatNumber(b.rest)} more projected`;
  return `${b.name}: ${formatNumber(b.value)} projected`;
}

function Bar({ bar, status }: { bar: MatchupBar; status: ScoreboardRow["status"] }) {
  const fill = bar.mine ? "bg-forest" : "bg-chart-other";
  return (
    <li className="grid grid-cols-[96px_minmax(0,1fr)_48px] items-center gap-2.5 md:grid-cols-[140px_minmax(0,1fr)_64px] md:gap-3.5">
      <span className={cn("truncate", bar.mine && "font-semibold")}>{bar.mine ? "You" : bar.name}</span>
      <span role="img" aria-label={spoken(bar, status)} className="flex h-3.5 overflow-hidden rounded-sm bg-track">
        <span className={fill} style={{ width: pct(bar.scoredFraction) }} />
        <span className={cn(fill, "opacity-35")} style={{ width: pct(bar.restFraction) }} />
      </span>
      <b className="text-right font-semibold tabular-nums">{formatNumber(bar.value)}</b>
    </li>
  );
}

function Bars({ bars }: { bars: MatchupBars | null }) {
  if (bars === null) return <p className="text-body text-muted">No matchup this week.</p>;
  return (
    <ul className="space-y-2.5">
      {bars.bars.map((b) => (
        <Bar key={b.mine ? "mine" : "opponent"} bar={b} status={bars.status} />
      ))}
    </ul>
  );
}

/** "This week": my matchup as one bar per team on one scale; final points, points so far plus the projected rest, or projections. */
export function ThisWeekBars({ board }: { board: ApiState<ScoreboardRow[]> }) {
  const bars = board.kind === "ready" ? matchupBars(board.data) : null;
  return (
    <Section title="This week" caption={bars ? CAPTION[bars.status] : undefined}>
      <ApiBoundary state={board}>{() => <Bars bars={bars} />}</ApiBoundary>
    </Section>
  );
}
