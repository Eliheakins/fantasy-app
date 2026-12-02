import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { LOCAL_EMAIL, useSession } from "@/lib/session";
import { api } from "@/api/client";
import type { ApiState } from "@/api/envelope";
import type { StatHealth, Status } from "@/api/types";
import { apiKey, useEnvelopeQuery } from "@/api/useEnvelope";
import { bannerMessages } from "@/lib/status";

const STAT_HEALTH_REFETCH_MS = 5 * 60_000;
/** Where the warnings are listed: the Admin page's "Data warnings" section. */
const WARNINGS_PATH = "/admin#warnings";

/** The stat app's health (plain JSON, not the envelope); null until it loads, if it fails, or while off.
 * Keyed like every /api GET, so it retries once and `["api"]` invalidation refetches it. */
function useStatHealth(enabled: boolean): StatHealth | null {
  const { data } = useQuery<StatHealth, Error>({
    queryKey: apiKey("/api/stat/health"),
    queryFn: async () => {
      const { data, response } = await api.GET("/api/stat/health");
      if (data === undefined) throw new Error(`stat health ${response.status}`);
      return data;
    },
    refetchInterval: STAT_HEALTH_REFETCH_MS,
    enabled,
  });
  return typeof data?.data_ready === "boolean" ? data : null;
}

/** The data warnings (stale sources, missing layers, failed refresh steps, stat data), from /api/status and the stat
 * health, with the /api/status state for a page that shows it. `enabled` false keeps both requests off. */
export function useNotices(enabled = true): { status: ApiState<Status>; messages: string[] } {
  const status = useEnvelopeQuery("/api/status", enabled ? {} : null);
  const statHealth = useStatHealth(enabled);
  return { status, messages: bannerMessages(status.kind === "ready" ? status.data : null, statHealth) };
}

/** Who can act on a data warning: the server's admin, and the laptop run (its one person, `LOCAL_EMAIL`). */
function useCanAct(): boolean {
  const session = useSession();
  return session.kind === "signedIn" && (session.me.email === LOCAL_EMAIL || session.me.is_admin);
}

/** How many data warnings the header shows: the count for whoever can act on them, 0 (and no requests) for everyone else. */
export function useHeaderWarnings(): number {
  return useNotices(useCanAct()).messages.length;
}

export const warningLabel = (count: number): string => `${count} ${count === 1 ? "warning" : "warnings"}`;

/** "2 warnings", linking to the list on the Admin page. */
export function WarningsLink({ count, className, onClick }: { count: number; className?: string; onClick?: () => void }) {
  return (
    <Link to={WARNINGS_PATH} className={className} onClick={onClick}>
      {warningLabel(count)}
    </Link>
  );
}

/** How to fix stale data, for whoever can: the command on a laptop run, the Refresh section below for the server's admin. */
function RefreshHint() {
  const session = useSession();
  if (session.kind !== "signedIn") return null;
  if (session.me.email === LOCAL_EMAIL) {
    return (
      <p className="mt-2">
        Run <code>make refresh</code>.
      </p>
    );
  }
  if (!session.me.is_admin) return null;
  return <p className="mt-2">Use Refresh now, below.</p>;
}

/** Each warning on its own line, then how to refresh for whoever can. */
export function NoticeDetails({ messages }: { messages: readonly string[] }) {
  return (
    <>
      <ul className="list-disc space-y-1 pl-5">
        {messages.map((m) => (
          <li key={m} className="break-words">
            {m}
          </li>
        ))}
      </ul>
      <RefreshHint />
    </>
  );
}
