import type { ApiState } from "@/api/envelope";
import { alertLineClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { type WinProbability, oddsErrorText } from "./logic";

const RUNNING_TEXT = "Win chances are still being simulated. Showing expected points for now.";

/** The line that stands in for the chance to win while it is missing: still simulating (a status line, always mounted so a
 * screen reader hears it appear) or failed (an alert). `className` spaces whichever line shows. */
export function OddsNote({ odds, className }: { odds: ApiState<WinProbability>; className?: string }) {
  const running = odds.kind === "running";
  return (
    <>
      <span role="status" className={cn("block text-caption text-muted", running && className)}>
        {running ? RUNNING_TEXT : ""}
      </span>
      {odds.kind === "error" && (
        <span role="alert" className={cn(alertLineClass, "block", className)}>
          {oddsErrorText(odds.error.message)}
        </span>
      )}
    </>
  );
}
