import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import type { League } from "@/api/types";
import type { DigestData } from "@/lib/digestTypes";
import { ExplainDelta, NOISE_PERCENT } from "@/viz";
import type { components } from "@/api/schema";
import { type ApiState, isPending, readyOr } from "@/api/envelope";
import { phaseOf } from "@/features/effects/phase";
import { useLeagueQuery } from "@/lib/league";
import { NEW_YORK } from "@/lib/week";
import { type OddsRun, type Visit, asMs, newAdds, oddsSince, readVisit, writeVisit } from "./visit";

type StatusChange = components["schemas"]["StatusChangeRow"];
const MIN_GAP_MS = 30 * 60_000; // a quick reload keeps showing the same changes
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    timeZone: NEW_YORK,
    timeZoneName: "short",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const oddsWhy = (what: string, fromRun: string, toRun: string) =>
  `Change in your ${what} between the saved simulation run of ${when(new Date(asMs(fromRun)).toISOString())} (the last one at or before your last visit) and the latest run, ${when(new Date(asMs(toRun)).toISOString())}. Percentage points.`;
const status = (s: string | null) => s ?? "healthy";

function OddsChange({ odds }: { odds: NonNullable<ReturnType<typeof oddsSince>> }) {
  return (
    <span>
      Season odds:{" "}
      {odds.playoffs !== null && (
        <ExplainDelta points={odds.playoffs} noise={NOISE_PERCENT} why={oddsWhy("chance to make the playoffs", odds.fromRun, odds.toRun)}>
          {" "}
          playoffs
        </ExplainDelta>
      )}
      {odds.playoffs !== null && odds.title !== null && ", "}
      {odds.title !== null && (
        <ExplainDelta points={odds.title} noise={NOISE_PERCENT} why={oddsWhy("title chance", odds.fromRun, odds.toRun)}>
          {" "}
          title
        </ExplainDelta>
      )}{" "}
      (% points)
    </span>
  );
}

type ChangesProps = { visit: Visit; league: League; history: OddsRun[] | null; changes: StatusChange[] | null; digest: DigestData | null };

/** What changed since the visit, as one run of text: odds, my players' status, new waiver adds; or that nothing did. */
function Changes({ visit, league, history, changes, digest }: ChangesProps) {
  const since = history && league.roster_id !== null ? oddsSince(history, league.roster_id, visit.at) : null;
  // in the playoffs the playoff chance no longer moves; the title chance is the one left
  const odds = since && phaseOf(league) !== "season" ? { ...since, playoffs: null } : since;
  const added = digest
    ? newAdds(
        digest.waivers.map((w) => w.get),
        visit.adds,
      )
    : [];
  const parts: { key: string; node: ReactNode }[] = [
    ...(odds ? [{ key: "odds", node: <OddsChange odds={odds} /> }] : []),
    ...(changes ?? []).map((c) => ({
      key: c.sleeper_id,
      node: <span>{`${c.full_name ?? c.sleeper_id}: ${status(c.before)} to ${status(c.after)}`}</span>,
    })),
    ...(added.length > 0 ? [{ key: "adds", node: <span>New on your waiver list: {added.join(", ")}</span> }] : []),
  ];
  if (parts.length === 0) return <span>No changes since then.</span>;
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={p.key}>
          {i > 0 && "; "}
          {p.node}
        </Fragment>
      ))}
      .
    </>
  );
}

/** The names of the parts whose request failed. */
const failedParts = (...parts: [ApiState<unknown>, string][]): string[] =>
  parts.filter(([s]) => s.kind === "error").map(([, name]) => name);

/** One league: "Since you last looked (time): …", read from this browser's stored visit, which is then moved to now. */
export function SinceLine({ league }: { league: League }) {
  const key = league.league_key;
  const [visit] = useState(() => readVisit(key)); // read once, before anything is written
  const history = useLeagueQuery(key, visit ? "/api/leagues/{league}/odds-history" : null);
  const changes = useLeagueQuery(key, visit ? "/api/leagues/{league}/status-changes" : null, visit ? { since: visit.at } : undefined);
  const digest = useLeagueQuery(key, "/api/leagues/{league}/digest");
  const written = useRef(false);
  // a part that did not load is not "no changes": name it, and keep the stored visit for next time
  const failed = visit === null ? [] : failedParts([history, "the season odds history"], [changes, "the player status changes"]);
  const ready = failed.length === 0 && !isPending(digest) && (visit === null || (!isPending(history) && !isPending(changes)));
  const adds = digest.kind === "ready" ? digest.data.waivers.map((w) => w.get) : (visit?.adds ?? []);
  useEffect(() => {
    if (!ready || written.current) return;
    written.current = true;
    if (visit && Date.now() - Date.parse(visit.at) < MIN_GAP_MS) return;
    writeVisit(key, { at: new Date().toISOString(), adds });
  }); // after the comparison was computed from `visit`, never before
  if (visit === null) return <span>First visit: we'll show changes from next time.</span>;
  if (failed.length > 0)
    return (
      <span role="alert" className="text-warning">
        Since you last looked ({when(visit.at)}): {failed.join(" and ")} did not load, so changes are not shown.
      </span>
    );
  return (
    <span>
      Since you last looked ({when(visit.at)}):{" "}
      <Changes visit={visit} league={league} history={readyOr(history)} changes={readyOr(changes)} digest={readyOr(digest)} />
    </span>
  );
}
