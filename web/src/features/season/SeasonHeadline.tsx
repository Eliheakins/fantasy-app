import type { ReactNode } from "react";
import { ApiBoundary, NoData } from "@/components/ApiBoundary";
import { useWho } from "@/lib/who";
import { OUT_MESSAGE, SEASON_OVER, type Phase } from "@/features/effects/phase";
import { useLeague, useLeagueApi, useLeagueRow } from "@/lib/league";
import { NO_ODDS_ROW, mine, oddsPercent } from "@/lib/odds";
import { useHeld } from "@/lib/useHeld";
import { Explain, ExplainDelta, NOISE_PERCENT } from "@/viz";

const TITLE_WAITING = "League";
const SIM_WHY =
  "Share of the stored simulated seasons in which your team earns this, from the latest saved run. Playoff odds, bye and title come from the same seasons.";
const changeWhy = (week: number | undefined, prev: number | null | undefined) =>
  `Your playoff chance in the latest saved run${week === undefined ? "" : ` (as of week ${week})`} minus the previous saved run${prev == null ? "" : ` (as of week ${prev})`}. Percentage points.`;

/** What League's PageHeader shows (the page renders it), and the line under it while there are no odds. */
export type SeasonHeadline = { title: ReactNode; answer?: ReactNode; notice?: ReactNode };

/** In the season the h1 is the playoff odds; the answer adds the week's change, the bye and the title chance. In the
 * playoffs the h1 is the title chance alone; out and over say so instead (`web/CLAUDE.md`). Until the odds load the h1
 * stays "League" and `notice` says why there are none. */
export function useSeasonHeadline(phase: Phase): SeasonHeadline {
  const who = useWho();
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const digest = useLeagueApi("/api/leagues/{league}/digest");
  const { league } = useLeague();
  const playoffLabel = useLeagueRow()?.playoff_label;
  const row = odds.kind === "ready" ? mine(odds.data) : null;
  const changeRow = digest.kind === "ready" ? mine(digest.data.odds_change) : null;
  const change = changeRow?.d_playoffs;
  const heading = (p: number | null, what: string) => (
    <>
      {who.name ? `${who.name}: ` : ""}
      <Explain why={SIM_WHY} inHeading>
        {oddsPercent(p)}
      </Explain>{" "}
      {what}
    </>
  );
  const done = phase === "out" ? OUT_MESSAGE : phase === "over" ? (playoffLabel ?? SEASON_OVER) : null;
  const shown: SeasonHeadline | null = done
    ? { title: done }
    : !row
      ? null
      : phase === "playoffs"
        ? { title: heading(row.p_title, "to win the title") }
        : {
            title: heading(row.p_playoffs, "to make the playoffs"),
            answer: (
              <>
                {change != null && (
                  <>
                    <ExplainDelta
                      points={change * 100}
                      noise={NOISE_PERCENT}
                      why={changeWhy(changeRow?.as_of_week, changeRow?.prev_as_of_week)}
                    />{" "}
                    <span className="text-muted">pp since the last week's run.</span>{" "}
                  </>
                )}
                A bye is <Explain why={SIM_WHY}>{oddsPercent(row.p_bye)}</Explain> and the title{" "}
                <Explain why={SIM_WHY}>{oddsPercent(row.p_title)}</Explain>.
              </>
            ),
          };
  // a refetch must not unmount the numbers the reader has open
  const held = useHeld(shown, shown == null, String(league));
  if (held) return held;
  return {
    title: TITLE_WAITING,
    notice: odds.kind !== "loading" && (
      <ApiBoundary state={odds}>{(rows) => <NoData message={rows.length > 0 ? NO_ODDS_ROW : undefined} />}</ApiBoundary>
    ),
  };
}
