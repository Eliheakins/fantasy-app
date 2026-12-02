import { PageHeader } from "@/components/PageHeader";
import { NeedAndRoot } from "@/features/season/NeedAndRoot";
import { ScheduleSection } from "@/features/season/outlook/OutlookSections";
import { useSeasonHeadline } from "@/features/season/SeasonHeadline";

/** League › Overview: the playoff odds and their change as the answer, what you need beside who to root for (the key
 * panel), then the remaining schedule. */
export default function League() {
  const { title, answer, notice } = useSeasonHeadline();
  return (
    <div>
      <PageHeader title={title} answer={answer} />
      {notice}
      <NeedAndRoot />
      <ScheduleSection />
    </div>
  );
}
