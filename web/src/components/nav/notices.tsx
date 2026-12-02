import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { LOCAL_EMAIL, useSession } from "@/lib/session";
import { api } from "@/api/client";
import type { StatHealth } from "@/api/types";
import { apiKey, useEnvelopeQuery } from "@/api/useEnvelope";
import { bannerMessages } from "@/lib/status";

const STAT_HEALTH_REFETCH_MS = 5 * 60_000;

/** The stat app's health (plain JSON, not the envelope); null until it loads or if it fails.
 * Keyed like every /api GET, so it retries once and `["api"]` invalidation refetches it. */
function useStatHealth(): StatHealth | null {
  const { data } = useQuery<StatHealth, Error>({
    queryKey: apiKey("/api/stat/health"),
    queryFn: async () => {
      const { data, response } = await api.GET("/api/stat/health");
      if (data === undefined) throw new Error(`stat health ${response.status}`);
      return data;
    },
    refetchInterval: STAT_HEALTH_REFETCH_MS,
  });
  return typeof data?.data_ready === "boolean" ? data : null;
}

/** The data notices (stale sources, missing layers, failed refresh steps, stat data), from /api/status and the stat health. */
export function useNotices(): string[] {
  const state = useEnvelopeQuery("/api/status");
  const statHealth = useStatHealth();
  return bannerMessages(state.kind === "ready" ? state.data : null, statHealth);
}

export const noticeLabel = (count: number): string => `${count} data ${count === 1 ? "notice" : "notices"}`;

/** How to fix stale data, for whoever can: the command on a laptop run, the Admin page for the server's admin, nothing for anyone else. */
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
  return (
    <p className="mt-2">
      <Link to="/admin" className="underline underline-offset-2">
        Refresh from Admin
      </Link>
      .
    </p>
  );
}

/** Each notice on its own line, then how to refresh for whoever can. */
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
