import { NeedAndRoot } from "@/features/season/NeedAndRoot";
import { ScheduleSection } from "@/features/season/outlook/OutlookSections";
import { SeasonHeader } from "@/features/season/SeasonHeader";

/** League › Overview: the playoff odds and their change as the answer, what you need beside who to root for (the key
 * panel), then the remaining schedule. */
export default function League() {
  return (
    <div>
      <SeasonHeader />
      <div>
        <NeedAndRoot />
        <ScheduleSection />
      </div>
    </div>
  );
}
