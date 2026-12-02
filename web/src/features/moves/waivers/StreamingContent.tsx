import { Pair } from "@/components/Pair";
import { useLeagueApi } from "@/lib/league";
import { useWho } from "@/lib/who";
import { StreamerTable } from "./StreamerTable";

/** Defenses and kickers to stream, side by side; mine highlighted and marked. */
export function StreamingContent() {
  const def = useLeagueApi("/api/leagues/{league}/streamers", { kind: "DEF" });
  const kickers = useLeagueApi("/api/leagues/{league}/streamers", { kind: "K" });
  const mineMarker = useWho().name ? "(theirs)" : "(yours)";
  return (
    <Pair>
      <StreamerTable label="Defenses" state={def} mineMarker={mineMarker} />
      <StreamerTable label="Kickers" state={kickers} mineMarker={mineMarker} />
    </Pair>
  );
}
