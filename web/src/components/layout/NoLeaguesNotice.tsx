import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { apiKey } from "@/api/useEnvelope";
import { Button } from "@/components/ui/button";
import { useLeague } from "@/lib/league";
import { linkButtonClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

const STRIP = "flex min-h-[44px] flex-wrap items-center gap-x-3 border-b border-l-4 border-line bg-panel px-4 text-body";

/** For an account that can see no league yet (a new friend): say so, and where to add one, instead of leaving every
 * page to report that it has no data. When the league list fails or has no data, say that with a retry, since every
 * league page waits on the list. */
export function NoLeaguesNotice() {
  const { leagues } = useLeague();
  const client = useQueryClient();
  if (leagues.kind === "error" || leagues.kind === "no_data") {
    const message = leagues.kind === "error" ? leagues.error.message : leagues.message;
    return (
      <p role="alert" className={cn(STRIP, "border-l-warning text-warning")}>
        <span>Leagues did not load: {message}</span>
        <Button variant="outline" size="sm" onClick={() => void client.refetchQueries({ queryKey: apiKey("/api/leagues") })}>
          Try again
        </Button>
      </p>
    );
  }
  if (leagues.kind !== "ready" || leagues.data.length > 0) return null;
  return (
    <p role="status" className={cn(STRIP, "border-l-focus")}>
      <span>You have no leagues yet.</span>
      <Link to="/my-leagues" className={linkButtonClass}>
        Add your Sleeper league
      </Link>
    </p>
  );
}
