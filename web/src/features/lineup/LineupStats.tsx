import type { ApiState } from "@/api/envelope";
import { PlayoffLabel } from "@/components/PlayoffLabel";
import { type Stat, StatStrip } from "@/components/StatStrip";
import { Explain, ExplainDelta, formatNumber, formatPercent } from "@/viz";
import { SLEEPER_POINTS_WHY, winChanceWhy } from "./explain";
import { type Option, type WinProbability, gapIsNoise } from "./logic";
import { OddsNote } from "./OddsNote";

type Props = {
  /** Every game is final: no chance to win, the skill slots are points scored. */
  final: boolean;
  option: Option | undefined;
  win: number | null;
  shown: number;
  now: number | null;
  gap: number | null;
  playoffLabel?: string | null;
  /** The win probabilities: while they run or after they fail, a line says so (none once the week is final). */
  odds: ApiState<WinProbability>;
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
export function LineupStats({ final, option, win, shown, now, gap, playoffLabel, odds }: Props) {
  const items: Stat[] = [
    { label: "Your lineup", value: formatNumber(shown), sub: "skill slots" },
    ...sleeperStats(now, gap),
    ...(!final && win !== null
      ? [{ label: "Chance to win", value: <Explain why={winChanceWhy(option)}>{formatPercent(win)}</Explain> }]
      : []),
  ];
  return (
    <section aria-label="Your lineup in numbers" className="page-part">
      {!final && <OddsNote odds={odds} className="mb-3" />}
      <PlayoffLabel label={playoffLabel} />
      <StatStrip items={items} />
    </section>
  );
}
