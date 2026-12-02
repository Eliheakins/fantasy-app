import { useId } from "react";
import { Link } from "react-router";
import type { ApiState } from "@/api/envelope";
import type { League } from "@/api/types";
import { ApiBoundary } from "@/components/ApiBoundary";
import { StatStrip } from "@/components/StatStrip";
import { chipClass, linkButtonClass } from "@/components/ui/styles";
import { useAllLeagues, useLeague, useLeagueQuery } from "@/lib/league";
import type { ScoreboardRow } from "@/lib/scoreboard";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/viz";
import { LeagueGameDay, useLiveStatus } from "../GameDay";
import { NO_LEAGUES_TEXT, leagueName } from "../weekLogic";
import { type MatchupScore, myMatchupScore, myOdds, oddsStats, teamLine } from "./logic";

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

const lineClass = "text-caption text-muted md:text-right";

/** The score, or a short line for every state that has none, so the corner never sits empty. */
function ScoreSlot({ board }: { board: ApiState<ScoreboardRow[]> }) {
  switch (board.kind) {
    case "loading":
      return (
        <p role="status" className={lineClass}>
          Loading the score…
        </p>
      );
    case "running":
      return (
        <p role="status" className={lineClass}>
          The score is still being worked out.
        </p>
      );
    case "no_data":
      return <p className={lineClass}>{board.message}</p>;
    case "error":
      return (
        <p role="alert" className={cn(lineClass, "text-warning")}>
          The score did not load: {board.error.message}
        </p>
      );
    case "ready": {
      const score = myMatchupScore(board.data);
      return score ? <Score score={score} /> : <p className={lineClass}>No matchup this week.</p>;
    }
  }
}

type Props = { league: League; live: boolean; intervalMs: number };

/** One league at a glance: team and record, this week's score, the live numbers while a game is on, and the season odds. */
function LeagueSummary({ league, live, intervalMs }: Props) {
  const key = league.league_key;
  const id = useId();
  const board = useLeagueQuery(key, "/api/leagues/{league}/scoreboard");
  const odds = useLeagueQuery(key, "/api/leagues/{league}/season-odds");
  const { setLeague } = useLeague();
  const name = leagueName(league);
  return (
    <article
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-4 border-panel-line not-first:max-md:mt-4 not-first:max-md:border-t not-first:max-md:pt-4 md:first:pr-[26px] md:not-first:border-l md:not-first:pl-[26px]"
    >
      <div className="flex flex-col gap-1.5 md:flex-row md:items-start md:justify-between md:gap-3">
        <div className="min-w-0">
          <h2 id={id} className="text-[18px] leading-[26px] font-semibold">
            {name}
          </h2>
          <p className="text-caption text-muted">{teamLine(league)}</p>
        </div>
        <ScoreSlot board={board} />
      </div>
      {live && <LeagueGameDay league={league} intervalMs={intervalMs} />}
      <ApiBoundary state={odds}>{(rows) => <StatStrip items={oddsStats(myOdds(rows))} />}</ApiBoundary>
      <Link
        to={{ pathname: "/team", search: `?league=${encodeURIComponent(key)}` }}
        onClick={() => setLeague(key)}
        className={cn(linkButtonClass, "self-start text-note leading-(--lh-body) text-focus underline-offset-2 hover:text-forest")}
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
            <div className="grid md:auto-cols-fr md:grid-flow-col">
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
