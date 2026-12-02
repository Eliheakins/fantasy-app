import { Suspense, lazy } from "react";
import { ApiBoundary } from "@/components/ApiBoundary";
import type { components } from "@/api/schema";
import type { League } from "@/api/types";
import { useEnvelopePolling, useEnvelopeQuery } from "@/api/useEnvelope";
import { possessive } from "@/lib/text";
import { Explain, formatNumber, formatPercent } from "@/viz";
import { isDecided, neededLine, players } from "./gameDayText";
import { leagueName } from "./weekLogic";

// recharts loads only once a game is live, so Home does not ship it on every visit
const WinChanceLine = lazy(() => import("./WinChanceLine").then((m) => ({ default: m.WinChanceLine })));

type GameDayData = components["schemas"]["GameDayData"];
const MS_PER_MINUTE = 60_000;
const STATUS_POLL_MS = MS_PER_MINUTE; // the live numbers appear and go away within a minute of the games
const FALLBACK_TICK_MINUTES = 10; // the live refresh's own interval, if the status does not say

/** Whether a game of the week is on (the live refresh's own switch) and how often it ticks. Shares the /api/status query with the top bar. */
export function useLiveStatus(): { live: boolean; intervalMs: number } {
  const state = useEnvelopeQuery("/api/status", {}, STATUS_POLL_MS);
  const live = state.kind === "ready" ? state.data.live_refresh : null;
  return {
    live: Boolean(live?.enabled && live.active),
    intervalMs: (live?.interval_minutes ?? FALLBACK_TICK_MINUTES) * MS_PER_MINUTE,
  };
}

type Now = NonNullable<GameDayData["current"]>;
const winWhy = (c: Now) =>
  `Share of simulated finishes of this week's matchup in which your total beats ${possessive(c.opp_team)}, counting points already scored. Projected finals: ${c.my_team} ${formatNumber(c.my_projected)}, ${c.opp_team} ${formatNumber(c.opp_projected)}; ${players(c.my_left)} for you, ${players(c.opp_left)} for them.`;

/** One league's live numbers while a game is on: the chance to win, both sides so far and projected, and the day's line. */
export function LeagueGameDay({ league, intervalMs }: { league: League; intervalMs: number }) {
  const { state, stale } = useEnvelopePolling("/api/leagues/{league}/game-day", { path: { league: league.league_key } }, intervalMs);
  const name = leagueName(league);
  if (state.kind === "error")
    return (
      <p role="alert" className="text-body text-warning">
        {name}: game-day numbers did not load: {state.error.message}
      </p>
    );
  if (state.kind === "loading")
    return (
      <p role="status" className="text-muted">
        {name}: loading…
      </p>
    );
  return <ApiBoundary state={state}>{(data) => <LeagueNumbers name={name} data={data} stale={stale} />}</ApiBoundary>;
}

function LeagueNumbers({ name, data, stale }: { name: string; data: GameDayData; stale: boolean }) {
  const { current: c, history, as_of } = data;
  if (!c) return <p className="text-body text-muted">{name}: no matchup in play this week.</p>;
  return (
    <div>
      {stale && (
        <p role="status" className="text-caption text-warning">
          The last refresh failed; these are the previous numbers.
        </p>
      )}
      {!isDecided(c) && (
        <p className="text-body">
          <Explain why={winWhy(c)}>
            <span className="text-heading font-semibold tabular-nums">{formatPercent(c.win_prob)}</span>
          </Explain>{" "}
          chance to win
        </p>
      )}
      <ul className="mt-1 space-y-0.5 text-body tabular-nums">
        <li>
          {c.my_team}: {formatNumber(c.my_points)} so far, projected {formatNumber(c.my_projected)}, {players(c.my_left)}
        </li>
        <li>
          {c.opp_team}: {formatNumber(c.opp_points)} so far, projected {formatNumber(c.opp_projected)}, {players(c.opp_left)}
        </li>
        <li>{neededLine(c)}</li>
      </ul>
      <div className="mt-2">
        <Suspense fallback={null}>
          <WinChanceLine history={history} now={as_of ? { at: as_of, win_prob: c.win_prob } : null} />
        </Suspense>
      </div>
    </div>
  );
}
