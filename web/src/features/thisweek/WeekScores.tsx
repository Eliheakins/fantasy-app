import type { League } from "@/api/types";
import type { ApiState } from "@/api/envelope";
import { useEnvelopeQuery } from "@/api/useEnvelope";
import {
  type ScoreboardRow,
  type ScoreboardSide,
  firstKickoff,
  isMine,
  matchupStatus,
  orderedSides,
  sideName,
  sideScore,
  sortMineFirst,
} from "@/lib/scoreboard";
import { ApiBoundary } from "@/components/ApiBoundary";
import { PlayoffLabel } from "@/components/PlayoffLabel";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAllLeagues, useEachLeague, useRefreshScores } from "@/lib/league";
import { winnerId } from "./scoreRules";
import { leagueName } from "./weekLogic";

/** Pulls live points from Sleeper now, then refetches every score; the live refresh does the same on its own timer. */
export function RefreshScores() {
  const refresh = useRefreshScores();
  // aria-disabled rather than disabled, so focus stays on the button while it works
  const onClick = () => {
    if (!refresh.isPending) refresh.mutate({});
  };
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="outline" size="sm" onClick={onClick} aria-disabled={refresh.isPending}>
        {refresh.isPending ? "Refreshing…" : "Refresh scores"}
      </Button>
      {/* always mounted, so a screen reader hears the result when it appears */}
      <p role="status" className="text-caption text-muted">
        {refresh.isSuccess ? "Scores refreshed." : ""}
      </p>
      {refresh.isError && (
        <p role="alert" className="text-caption text-warning">
          The scores did not refresh: {refresh.error.message}
        </p>
      )}
    </div>
  );
}

function spoken(side: ScoreboardSide, status: ScoreboardRow["status"]): string {
  const s = sideScore(side, status);
  const unit = s.unit === "final" ? "" : s.unit === "proj" ? " projected" : " so far";
  return `${sideName(side)} ${s.value}${unit}${s.win ? `, ${s.win} to win` : ""}`;
}

/** One team's line: the winner of a final in bold, the loser muted. */
function TeamLine({ side, row, winner }: { side: ScoreboardSide; row: ScoreboardRow; winner: number | null }) {
  const s = sideScore(side, row.status);
  const tone = winner === null ? "" : winner === side.roster_id ? "font-semibold text-ink" : "font-normal text-muted";
  return (
    <div className={cn("flex items-baseline gap-3", tone)}>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
        <span className="max-w-full truncate">{sideName(side)}</span>
        {s.win && (
          <span className="whitespace-nowrap text-caption font-normal text-muted">
            {s.projected ? `proj ${s.projected} · ` : ""}
            {s.win} to win
          </span>
        )}
      </span>
      <span className="min-w-16 whitespace-nowrap text-right tabular-nums">
        {s.unit === "proj" && <span className="mr-1 text-caption font-normal text-muted">proj</span>}
        {s.value}
      </span>
    </div>
  );
}

function Matchup({ row, kickoff }: { row: ScoreboardRow; kickoff: Date | null }) {
  const [first, second] = orderedSides(row);
  const status = matchupStatus(row.status, kickoff);
  const winner = winnerId(row);
  return (
    <li
      aria-label={`${row.playoff_label ? `${row.playoff_label}: ` : ""}${spoken(first, row.status)}, ${spoken(second, row.status)}, ${status}`}
      className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2.5", isMine(row) && "mine-row")}
    >
      <div className="space-y-0.5">
        <TeamLine side={first} row={row} winner={winner} />
        <TeamLine side={second} row={row} winner={winner} />
        <PlayoffLabel label={row.playoff_label} />
      </div>
      <span
        className={cn("w-14 text-right text-caption sm:w-20", row.status === "Live" ? "font-semibold text-ink" : "font-normal text-muted")}
      >
        {status}
      </span>
    </li>
  );
}

function BoardRows({ state, kickoff }: { state: ApiState<ScoreboardRow[]> | undefined; kickoff: Date | null }) {
  if (state?.kind === "error")
    return (
      <p role="alert" className="text-body text-warning">
        The scores did not load: {state.error.message}
      </p>
    );
  if (!state || state.kind === "loading")
    return (
      <p role="status" className="text-body text-muted">
        Loading scores…
      </p>
    );
  return (
    <ApiBoundary state={state}>
      {(rows) =>
        rows.length ? (
          <ul className="divide-y divide-track">
            {sortMineFirst(rows).map((row) => (
              <Matchup key={`${row.week}-${row.a.roster_id}`} row={row} kickoff={kickoff} />
            ))}
          </ul>
        ) : (
          <p className="text-body text-muted">No matchups are set for this week yet.</p>
        )
      }
    </ApiBoundary>
  );
}

type BoardProps = { league: League; state: ApiState<ScoreboardRow[]> | undefined; kickoff: Date | null };

/** One league's scoreboard: every matchup of the week, my game first on the tint. */
export function LeagueBoard({ league, state, kickoff }: BoardProps) {
  // a bye, a title or an elimination leaves my matchup out or unlabelled: show the league's label once, here
  const showLeagueLabel = state?.kind === "ready" && league.playoff_label && !state.data.some((r) => isMine(r) && r.playoff_label);
  return (
    <Section title={leagueName(league)}>
      {showLeagueLabel && (
        <div className="mb-1">
          <PlayoffLabel label={league.playoff_label} />
        </div>
      )}
      <BoardRows state={state} kickoff={kickoff} />
    </Section>
  );
}

type WeekScoresState = {
  leagues: ApiState<League[]>;
  /** One scoreboard state per league, in the league list's order. */
  boards: ApiState<ScoreboardRow[]>[];
  week: number | null;
  live: boolean;
  allFinal: boolean;
  kickoff: Date | null;
};

/** Every league's scoreboard for the week, always my own teams, and the week's first kickoff for matchups still to start. */
export function useWeekScores(): WeekScoresState {
  const leagues = useAllLeagues();
  const calendar = useEnvelopeQuery("/api/week-calendar");
  const list = leagues.kind === "ready" ? leagues.data : [];
  const boards = useEachLeague(
    list.map((l) => l.league_key),
    "/api/leagues/{league}/scoreboard",
  );
  const rows = boards.flatMap((b) => (b.kind === "ready" ? b.data : []));
  return {
    leagues,
    boards,
    week: rows[0]?.week ?? null,
    live: rows.some((r) => r.status === "Live"),
    // only when every board is in: a board that did not load may hold a game still on
    allFinal: boards.every((b) => b.kind === "ready") && rows.length > 0 && rows.every((r) => r.status === "Final"),
    kickoff: calendar.kind === "ready" ? firstKickoff(calendar.data.kickoffs) : null,
  };
}
