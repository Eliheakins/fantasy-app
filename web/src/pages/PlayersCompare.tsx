import { useEffect, useId } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { readyOr } from "@/api/envelope";
import { sectionHeadingClass } from "@/components/Section";
import { navSearch } from "@/components/nav/links";
import { PageHeader } from "@/components/PageHeader";
import { PlayerPicker } from "@/features/players/PlayerPicker";
import { CompareSummary } from "@/features/players/CompareSummary";
import { PlayerSections } from "@/features/players/PlayerSections";
import { RosterPicks } from "@/features/players/RosterPicks";
import { MAX_COMPARE, parseCompareIds, withoutPlayer, withPlayer } from "@/features/players/profile";
import { useKnownIds, usePlayer } from "@/features/players/usePlayer";
import { useProfiles } from "@/features/players/useProfile";
import { sharedDomain } from "@/viz";
import type { Domain } from "@/viz/rangeAxis";
import type { PlayerProfile } from "@/features/players/profile";
import { Button } from "@/components/ui/button";
import { eyebrowClass, linkButtonClass } from "@/components/ui/styles";

const GRID_BY_COUNT: Record<number, string> = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3" };

function Column({ gsisId, onRemove, domain }: { gsisId: string; onRemove: () => void; domain: Domain | null }) {
  const { pathname, search } = useLocation();
  const player = usePlayer(gsisId);
  const info = readyOr(player);
  const unknown = player.kind === "ready" && info === null;
  const name = unknown ? "Player not found" : (info?.full_name ?? gsisId);
  return (
    <div role="group" aria-label={name} className="min-w-0 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className={sectionHeadingClass}>
          {unknown ? (
            name
          ) : (
            <Link
              to={{ pathname: `/players/${encodeURIComponent(gsisId)}`, search: navSearch("/players/:gsisId", search, pathname) }}
              className={linkButtonClass}
            >
              {name}
            </Link>
          )}
        </h2>
        <Button variant="ghost" aria-label={`Remove ${name}`} onClick={onRemove}>
          Remove
        </Button>
      </div>
      {unknown && <p className="text-body text-muted">No player in the stat data has the id {gsisId}.</p>}
      {info && <p className={eyebrowClass}>{[info.position, info.team].filter(Boolean).join(" · ")}</p>}
      {info && <PlayerSections gsisId={gsisId} level={3} name={name} domain={domain} here={{ pathname, search }} />}
    </div>
  );
}

/** No one picked yet: what the page does, the search, and quick picks from your roster. */
function EmptyState({ onPick }: { onPick: (gsisId: string) => void }) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col items-center gap-2 border-y border-rule px-2 py-9 text-center md:px-4 md:py-14"
    >
      <h2 id={headingId} className={sectionHeadingClass}>
        Pick two or three players to compare
      </h2>
      <p className="measure text-caption text-muted">Their stats, usage and outlook appear side by side.</p>
      <div className="mt-3 w-full max-w-md text-left">
        <PlayerPicker exclude={[]} onPick={onPick} />
      </div>
      <RosterPicks exclude={[]} onPick={onPick} />
    </section>
  );
}

/** Two or three players side by side with the player page's sections; the ids live in repeated ?p= params. */
export default function PlayersCompare() {
  const [params, setParams] = useSearchParams();
  const ids = parseCompareIds(params);
  const setIds = (next: string[], replace = false) =>
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        out.delete("p");
        next.forEach((id) => out.append("p", id));
        return out;
      },
      { replace },
    );
  // A hand-edited URL with repeats, blanks or more than three ids is rewritten to what the page shows.
  const raw = params.getAll("p").join("\n");
  useEffect(() => {
    if (raw !== "" && raw !== ids.join("\n")) setIds(ids, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);
  const known = useKnownIds(ids) ?? [];
  const profileStates = useProfiles(known);
  const loaded = profileStates.flatMap((s) => (s.kind === "ready" ? [s.data] : []));
  const allLoaded = known.length >= 2 && loaded.length === known.length;
  const domain = sharedDomain(loaded.map((p: PlayerProfile) => ({ p10: p.p10, p50: p.median, p90: p.p90 })));
  const names = loaded.map((p) => p.full_name ?? p.gsis_id);
  return (
    <div className="space-y-6">
      <PageHeader visuallyHidden title="Compare players" />
      {ids.length === 0 && <EmptyState onPick={(id) => setIds([id])} />}
      {ids.length > 0 && ids.length < MAX_COMPARE && <PlayerPicker exclude={ids} onPick={(id) => setIds(withPlayer(ids, id))} />}
      {allLoaded && <CompareSummary ids={known} names={names} profiles={loaded} domain={domain} />}
      {ids.length > 0 && (
        <div className={`grid grid-cols-1 gap-8 ${GRID_BY_COUNT[ids.length] ?? ""}`}>
          {ids.map((id) => (
            <Column key={id} gsisId={id} onRemove={() => setIds(withoutPlayer(ids, id))} domain={domain} />
          ))}
        </div>
      )}
    </div>
  );
}
