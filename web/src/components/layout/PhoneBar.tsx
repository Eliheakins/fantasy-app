import { LeagueSheet } from "@/components/nav/LeagueSheet";
import { PageList } from "@/components/nav/PageList";
import { AskLink } from "./AskBox";

/** The 52 px Forest bar below md: the tab name (opens every page), the league chip (league, team, week, notices) and Ask. */
export function PhoneBar() {
  return (
    <div className="flex h-[52px] items-center gap-2 pr-1 pl-2.5 md:hidden">
      <PageList />
      <LeagueSheet />
      <AskLink />
    </div>
  );
}
