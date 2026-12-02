import { alertLineClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { Section } from "@/components/Section";
import { CopySummaryButton } from "./CopySummaryButton";
import { TodoList } from "./TodoList";
import { useTodos } from "./useTodos";
import { WeekStrip } from "./WeekStrip";

const ORDER =
  "Ordered by what expires first, then by effect: playoff-odds change first, then fantasy points, then items with no number. The two units are not converted into each other.";

/** Home under the leagues: the to-dos of both leagues (Copy summary on the heading row), then the week's days. */
export function ThisWeekBoard() {
  const { pending, todos, failed, calendarState, leaguesError, now } = useTodos();
  return (
    <>
      <Section title="To do, both leagues" action={<CopySummaryButton todos={todos} pending={pending} />} howCalculated={ORDER}>
        {leaguesError !== null ? (
          <p role="alert" className="text-body text-warning">
            The leagues did not load, so there are no to-dos to show: {leaguesError}
          </p>
        ) : pending ? (
          <p role="status" className="text-muted">
            Loading your to-dos…
          </p>
        ) : (
          <TodoList todos={todos} />
        )}
        {failed.length > 0 && (
          <p role="alert" className={cn(alertLineClass, "mt-3")}>
            Some to-dos did not load for: {failed.join(", ")}.
          </p>
        )}
      </Section>
      <WeekStrip state={calendarState} now={now} />
    </>
  );
}
