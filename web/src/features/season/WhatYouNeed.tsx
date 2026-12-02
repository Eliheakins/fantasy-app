import { ApiBoundary } from "@/components/ApiBoundary";
import { sectionCaptionClass, sectionHeadingClass } from "@/components/Section";
import { useLeagueApi } from "@/lib/league";
import { oddsPercent } from "@/lib/odds";
import { Explain, formatPercent } from "@/viz";
import { needSentence, needTable } from "./logic";
import type { WinNeedRow } from "./types";

const BAR_WIDTH = 112;
const BAR_HEIGHT = 8;
const NO_TABLE = "Not computed yet. It comes with the next data refresh.";
const THIN = "Too few simulated seasons behind these numbers to say.";

const needWhy = (wins: number, games: number, row: WinNeedRow) =>
  `Among the ${row.n_runs.toLocaleString("en-US")} simulated seasons where you win ${wins} of your next ${games} (${formatPercent(row.p_condition)} of all seasons), the share in which you make the playoffs.`;

function Line({ wins, games, row }: ReturnType<typeof needTable>[number]) {
  const label = `Win ${wins} of ${games}`;
  return (
    <li className="flex min-h-[44px] flex-wrap items-center gap-x-3">
      <span className="w-24 shrink-0">{label}</span>
      {row === null ? (
        <span className="text-caption text-muted">never happened in the simulated seasons</span>
      ) : (
        <>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <svg aria-hidden="true" width={BAR_WIDTH} height={BAR_HEIGHT} className="shrink-0">
              <rect width={BAR_WIDTH} height={BAR_HEIGHT} rx={2} className="fill-surface" />
              <rect width={row.p_playoffs * BAR_WIDTH} height={BAR_HEIGHT} rx={2} className="fill-focus" />
            </svg>
            <span className="w-12 text-right font-semibold tabular-nums">
              <Explain row why={needWhy(wins, games, row)}>
                {oddsPercent(row.p_playoffs)}
              </Explain>
            </span>
          </span>
          <span className="text-caption text-muted">{formatPercent(row.p_condition)} of seasons</span>
        </>
      )}
    </li>
  );
}

/** Playoff odds by how many of the next four games are won: one half of the League overview's key panel. */
export function WhatYouNeed() {
  const state = useLeagueApi("/api/leagues/{league}/win-needs");
  return (
    <div>
      <h2 className={sectionHeadingClass}>What you need</h2>
      <p className={sectionCaptionClass}>Playoff odds by wins in your next games, from the same simulated seasons as the odds above.</p>
      <ApiBoundary state={state}>
        {(rows) => {
          const sentence = needSentence(rows);
          if (rows.length === 0) return <p className="mt-2.5 text-body text-muted">{NO_TABLE}</p>;
          if (sentence === null) return <p className="mt-2.5 text-body text-muted">{THIN}</p>;
          return (
            <>
              <p className="measure mt-2.5 text-body md:mt-3.5">{sentence}</p>
              <ul className="mt-2">
                {needTable(rows).map((l) => (
                  <Line key={l.wins} {...l} />
                ))}
              </ul>
            </>
          );
        }}
      </ApiBoundary>
    </div>
  );
}
