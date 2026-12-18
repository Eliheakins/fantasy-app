import { PageHeader } from "@/components/PageHeader";
import { phaseOf } from "@/features/effects/phase";
import { NeedAndRoot } from "@/features/season/NeedAndRoot";
import { MyBracket, ScheduleSection } from "@/features/season/outlook/OutlookSections";
import { useSeasonHeadline } from "@/features/season/SeasonHeadline";
import { useLeagueRow } from "@/lib/league";

/** League › Overview: the playoff odds and their change as the answer, what you need beside who to root for (the key
 * panel), then the remaining schedule. Once my team's playoffs start: the title chance (or that I am out, or the season is over), then the bracket. */
export default function League() {
  const phase = phaseOf(useLeagueRow());
  const playoffs = phase !== "season";
  const { title, answer, notice } = useSeasonHeadline(phase);
  return (
    <div>
      <PageHeader title={title} answer={answer} />
      {notice}
      {playoffs ? (
        <MyBracket />
      ) : (
        <>
          <NeedAndRoot />
          <ScheduleSection />
        </>
      )}
    </div>
  );
}
