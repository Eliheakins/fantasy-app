import { useEnvelopeQuery } from "@/api/useEnvelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { NoticeDetails, useNotices } from "@/components/nav/notices";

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
