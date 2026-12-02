import { useLocation } from "react-router";
import { TeamSelect, WeekSelect } from "@/components/nav/HeaderSelects";
import { LeagueSwitch } from "@/components/nav/LeagueSwitch";
import { NoticeChip } from "@/components/nav/NoticeChip";
import { isHome } from "@/nav";
import { AskBox } from "./AskBox";

/** The header band's 40 px top row from md up: league switch and team on the left (Home covers both leagues, so no
 * team), week, Ask and the data-notice chip on the right. */
export function TopBar() {
  const { pathname } = useLocation();
  return (
    <div className="mx-auto flex h-[40px] w-full max-w-page items-center gap-3 px-[var(--page-pad)]">
      <LeagueSwitch tone="band" />
      {!isHome(pathname) && <TeamSelect tone="band" />}
      <div className="ml-auto flex items-center gap-3">
        <WeekSelect tone="band" />
        <AskBox />
        <NoticeChip />
      </div>
    </div>
  );
}
