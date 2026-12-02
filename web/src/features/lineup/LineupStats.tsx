import type { ReactNode } from "react";
import { PlayoffLabel } from "@/components/PlayoffLabel";
import { StatStrip } from "@/components/StatStrip";
import { Explain, ExplainDelta, formatNumber, formatPercent } from "@/viz";
import { SLEEPER_POINTS_WHY, winChanceWhy } from "./explain";
import { cn } from "@/lib/utils";
import { type WinProbability, gapIsNoise, oddsErrorText } from "./logic";

type Option = WinProbability["options"][number];
type Stat = { label: string; value: ReactNode; sub?: ReactNode };

type Props = {
  /** Every game is final: no chance to win, the skill slots are points scored. */
  final: boolean;
  option: Option | undefined;
  win: number | null;
  shown: number;
  now: number | null;
  gap: number | null;
  playoffLabel?: string | null;
  /** Win probabilities are still running: a status line says so. */
  simulating?: boolean;
  /** Why the win probabilities did not load, or null: an alert line says so. */
  oddsError?: string | null;
};

function sleeperStats(now: number | null, gap: number | null): Stat[] {
  if (now === null) return [];
  const difference: Stat =
    gap === null || gapIsNoise(gap)
      ? { label: "Difference", value: "Same", sub: "Sleeper's lineup is the same" }
      : { label: "Difference", value: <ExplainDelta points={gap} why={SLEEPER_POINTS_WHY} />, sub: "Sleeper's lineup against yours" };
  return [{ label: "Sleeper's lineup", value: formatNumber(now), sub: "skill slots" }, difference];
}

/** The lineup's key numbers: yours, what is set in Sleeper and the difference, plus the chance to win while games are left. */
export function LineupStats({ final, option, win, shown, now, gap, playoffLabel, simulating = false, oddsError = null }: Props) {
  const items: Stat[] = [
    { label: "Your lineup", value: formatNumber(shown), sub: "skill slots" },
    ...sleeperStats(now, gap),
    ...(!final && win !== null
      ? [{ label: "Chance to win", value: <Explain why={winChanceWhy(option)}>{formatPercent(win)}</Explain> }]
      : []),
  ];
  return (
    <section aria-label="Your lineup in numbers" className="page-part">
      {/* always mounted, so a screen reader hears the text when it appears */}
      <p role="status" className={cn("text-caption text-muted", simulating && "mb-3")}>
        {simulating ? "Win probabilities are still being simulated. Showing expected points for now." : ""}
      </p>
      {oddsError !== null && (
        <p role="alert" className="mb-3 text-caption text-warning">
          {oddsErrorText(oddsError)}
        </p>
      )}
      <PlayoffLabel label={playoffLabel} />
      <StatStrip items={items} />
    </section>
  );
}
