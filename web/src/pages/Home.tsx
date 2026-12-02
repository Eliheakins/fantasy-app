import { PageHeader } from "@/components/PageHeader";
import { LeagueSummaries } from "@/features/thisweek/leagues/LeagueSummary";
import { ThisWeekBoard } from "@/features/thisweek/ThisWeekBoard";

/** Home › Overview: both leagues at a glance (the key panel, with the live numbers while a game is on), then the to-dos
 * of both leagues and the week's days. */
export default function Home() {
  return (
    <div>
      <PageHeader title="What should I do this week?" />
      <div>
        <LeagueSummaries />
        <ThisWeekBoard />
      </div>
    </div>
  );
}
