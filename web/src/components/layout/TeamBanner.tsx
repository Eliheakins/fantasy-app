import { useLocation } from "react-router";
import { useTeam } from "@/lib/teamContext";
import { isHome } from "@/nav";
import { linkButtonClass } from "@/components/ui/styles";

const STRIP = "flex min-h-[44px] flex-wrap items-center gap-x-3 border-b border-l-4 border-line border-l-focus bg-panel px-4 text-body";

/** Sticky strip under the 52 px bar on phones, so a scrolled screenshot is never misread as the owner's view (from
 * 768 px up the sticky header's team select says it): it names the viewed team,
 * or explains that a link named a team that is not in this league. Empty on Home, which covers both leagues. */
export function TeamBanner() {
  const { viewed, setTeam, notice, dismissNotice } = useTeam();
  const home = isHome(useLocation().pathname);
  return (
    <div aria-live="polite" role="status" className="sticky top-[var(--chrome-h)] z-banner md:static">
      {!home && (
        <>
          {viewed && (
            <p className={STRIP}>
              <span>Viewing as {viewed.team_name ?? `Team ${viewed.roster_id}`}</span>
              <button type="button" onClick={() => setTeam(null)} className={linkButtonClass}>
                Back to my team
              </button>
            </p>
          )}
          {!viewed && notice && (
            <p className={STRIP}>
              <span>{notice}</span>
              <button type="button" onClick={dismissNotice} className={linkButtonClass}>
                Dismiss
              </button>
            </p>
          )}
        </>
      )}
    </div>
  );
}
