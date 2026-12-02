import { useEnvelopeQuery } from "@/api/useEnvelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { useNotices } from "@/components/nav/notices";
import { LOCAL_EMAIL, useSession } from "@/lib/session";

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
function NoticeDetails({ messages }: { messages: readonly string[] }) {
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

/** Every data warning (the same list the header counts), then the active players with no nflverse history; "No data
 * warnings." when there are neither. */
export function DataWarnings() {
  const { status, messages } = useNotices();
  const unmatched = useEnvelopeQuery("/api/unmatched");
  return (
    <ApiBoundary state={status}>
      {() => (
        <ApiBoundary state={unmatched}>
          {({ count, names }) => (
            <div className="text-body text-ink">
              {messages.length === 0 && count === 0 && <p>No data warnings.</p>}
              {messages.length > 0 && <NoticeDetails messages={messages} />}
              {count > 0 && (
                <div className="mt-3">
                  <p>{count} active players have no nflverse history yet.</p>
                  {names.length > 0 && <p className="mt-1 text-caption break-words text-muted">{names.join(", ")}</p>}
                </div>
              )}
            </div>
          )}
        </ApiBoundary>
      )}
    </ApiBoundary>
  );
}
