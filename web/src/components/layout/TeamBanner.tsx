import { useLocation } from "react-router";
import { useTeam } from "@/lib/teamContext";
import { teamLabel, useShownTeam } from "@/lib/who";
import { isHome } from "@/nav";
import { linkButtonClass, noticeStripClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

const STRIP = cn(noticeStripClass, "border-l-focus");

/** Sticky strip under the 52 px bar on phones, so a scrolled screenshot is never misread as the owner's view (from
 * 768 px up the sticky header's team select says it): it names the viewed team,
 * or explains that a link named a team that is not in this league. Empty on Home, which covers both leagues. */
export function TeamBanner() {
  const { viewed, setTeam, notice, dismissNotice } = useTeam();
  const shown = useShownTeam();
  const home = isHome(useLocation().pathname);
  return (
    <div aria-live="polite" role="status" className="sticky top-(--chrome-h) z-banner md:static">
      {shown && (
        <p className={STRIP}>
          <span>Viewing as {teamLabel(shown)}</span>
          <button type="button" onClick={() => setTeam(null)} className={linkButtonClass}>
            Back to my team
          </button>
        </p>
      )}
      {!home && !viewed && notice && (
        <p className={STRIP}>
          <span>{notice}</span>
          <button type="button" onClick={dismissNotice} className={linkButtonClass}>
            Dismiss
          </button>
        </p>
      )}
    </div>
  );
}
