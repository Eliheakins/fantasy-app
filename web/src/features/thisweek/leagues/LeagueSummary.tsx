import { useId } from "react";
import { Link } from "react-router";
import type { ApiState } from "@/api/envelope";
import type { League } from "@/api/types";
import { ApiBoundary, StateLine } from "@/components/ApiBoundary";
import { sectionHeadingClass } from "@/components/Section";
import { StatStrip } from "@/components/StatStrip";
import { accentLinkClass, chipClass } from "@/components/ui/styles";
import { NO_LEAGUES_TEXT, leagueName, useAllLeagues, useLeague, useLeagueQuery } from "@/lib/league";
import type { ScoreboardRow } from "@/lib/scoreboard";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/viz";
import { LeagueGameDay, useLiveStatus } from "../GameDay";
import { mine, oddsStats } from "@/lib/odds";
import { doneMessage, phaseOf } from "@/features/effects/phase";
import { type MatchupScore, myMatchupScore, teamLine } from "./logic";

/** "Final · Lost 119.8–188.1 · vs Seals"; "Live · 30.0–22.0 so far"; "Not started · proj 118.0–104.0". */
function Score({ score }: { score: MatchupScore }) {
  const numbers = `${formatNumber(score.me)}–${formatNumber(score.them)}`;
  return (
    <div className="whitespace-nowrap md:text-right">
      <p className="flex items-baseline gap-2 md:justify-end">
        <span className={chipClass}>{score.status}</span>
        <span>
          {score.outcome && `${score.outcome} `}
          {score.status === "Not started" && "proj "}
          <b className="font-semibold tabular-nums">{numbers}</b>
          {score.status === "Live" && " so far"}
        </span>
      </p>
      <p className="text-caption text-muted">vs {score.opponent}</p>
    </div>
  );
}

/** The score, or a short line for every state that has none, so the corner never sits empty. `none` is the playoff
 * label ("Bye this round") when there is one. */
function ScoreSlot({ board, none }: { board: ApiState<ScoreboardRow[]>; none: string }) {
  return (
    <StateLine state={board} what="the score" className="md:text-right">
      {(rows) => {
        const score = myMatchupScore(rows);
        return score ? <Score score={score} /> : <p className="text-caption text-muted md:text-right">{none}</p>;
      }}
    </StateLine>
  );
}

type Props = { league: League; live: boolean; intervalMs: number };

/** One league at a glance: team and record, this week's score, the live numbers while a game is on, and the season odds
 * (the title chance alone in the playoffs; a line instead once out or over). */
function LeagueSummary({ league, live, intervalMs }: Props) {
  const key = league.league_key;
  const id = useId();
  const board = useLeagueQuery(key, "/api/leagues/{league}/scoreboard");
  const odds = useLeagueQuery(key, "/api/leagues/{league}/season-odds");
  const { setLeague } = useLeague();
  const name = leagueName(league);
  const phase = phaseOf(league);
  const done = doneMessage(phase, league.playoff_label);
  return (
    <article aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5 md:flex-row md:items-start md:justify-between md:gap-3">
        <div className="min-w-0">
          <h2 id={id} className={sectionHeadingClass}>
            {name}
          </h2>
          <p className="text-caption text-muted">{teamLine(league)}</p>
        </div>
        <ScoreSlot board={board} none={league.playoff_label ?? "No matchup this week."} />
      </div>
      {live && <LeagueGameDay league={league} intervalMs={intervalMs} />}
      {done ? (
        <p className="text-body">{done}</p>
      ) : (
        <ApiBoundary state={odds}>{(rows) => <StatStrip items={oddsStats(mine(rows), phase === "playoffs")} />}</ApiBoundary>
      )}
      <Link
        to={{ pathname: "/team", search: `?league=${encodeURIComponent(key)}` }}
        onClick={() => setLeague(key)}
        className={cn(accentLinkClass, "self-start")}
      >
        Open {name} <span aria-hidden>›</span>
      </Link>
    </article>
  );
}

/** Home's key panel: every league's summary side by side (stacked on phones). Always my own teams. */
export function LeagueSummaries() {
  const leagues = useAllLeagues();
  const { live, intervalMs } = useLiveStatus();
  return (
    <section aria-label="Your leagues" className="page-part key-panel">
      <ApiBoundary state={leagues}>
        {(list) =>
          list.length === 0 ? (
            <p className="text-body text-muted">{NO_LEAGUES_TEXT}</p>
          ) : (
            <div className="panel-split">
              {list.map((l) => (
                <LeagueSummary key={l.league_key} league={l} live={live} intervalMs={intervalMs} />
              ))}
            </div>
          )
        }
      </ApiBoundary>
    </section>
  );
}
