import { useId } from "react";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Button } from "@/components/ui/button";
import { useLeagueApi } from "@/lib/league";

/** How many of the roster's players to offer: the ones projected highest over the next games. */
const PICKS = 6;

type Props = { exclude: readonly string[]; onPick: (gsisId: string) => void };

/** Quick picks for Compare: a chip per player on your roster, best projected first. Keeps its own small loading and error
 * lines so the empty state does not jump. */
export function RosterPicks({ exclude, onPick }: Props) {
  const state = useLeagueApi("/api/leagues/{league}/outlook", { scope: "mine" });
  const labelId = useId();
  if (state.kind === "loading") {
    return (
      <p role="status" className="text-caption text-muted">
        Loading your roster…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <p role="alert" className="text-caption text-warning">
        Your roster did not load: {state.error.message}
      </p>
    );
  }
  return (
    <ApiBoundary state={state}>
      {(rows) => {
        const picks = rows
          .filter((r) => !exclude.includes(r.gsis_id))
          .sort((a, b) => (b.next_ppg ?? -1) - (a.next_ppg ?? -1))
          .slice(0, PICKS);
        if (picks.length === 0) return null;
        return (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span id={labelId} className="text-caption text-muted">
              From your roster
            </span>
            <ul aria-labelledby={labelId} className="flex flex-wrap justify-center gap-2">
              {picks.map((r) => (
                <li key={r.gsis_id}>
                  <Button variant="outline" size="sm" onClick={() => onPick(r.gsis_id)}>
                    {r.full_name}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </ApiBoundary>
  );
}
