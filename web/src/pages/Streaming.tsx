import { PageHeader } from "@/components/PageHeader";
import { StreamingContent } from "@/features/moves/waivers/WaiversView";

/** Adds & trades › Streaming: defenses and kickers to stream, side by side. */
export default function Streaming() {
  return (
    <div>
      <PageHeader visuallyHidden title="Streaming" />
      <div>
        <StreamingContent />
      </div>
    </div>
  );
}
