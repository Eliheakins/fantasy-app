import { PageHeader } from "@/components/PageHeader";
import { StrengthStrip } from "@/features/moves/trade/StrengthSection";
import { PlayersView } from "@/features/players/PlayersView";

/** My team › Roster: where the roster is strong or thin by position, then every player's outlook. */
export default function Roster() {
  return (
    <div>
      <PageHeader title="Roster" visuallyHidden />
      <div>
        <StrengthStrip />
        <PlayersView />
      </div>
    </div>
  );
}
