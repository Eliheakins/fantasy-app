import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import { cn } from "@/lib/utils";
import { type StripDay, type WeekCalendar, buildStrip, stripNotes, unplacedWaivers } from "./weekLogic";

const METHOD = "Times are New York. Sleeper gives the waiver day, not the hour; the Friday injury report is the NFL's usual schedule.";

function Day({ d }: { d: StripDay }) {
  return (
    <li
      aria-current={d.isToday ? "date" : undefined}
      className={cn(
        "flex min-h-[72px] min-w-0 flex-col gap-0.5 border-l border-rule px-3.5 py-2.5 text-caption text-muted first:border-l-0 first:pl-0",
        d.isToday && "rounded-lg border-transparent bg-panel first:pl-3.5 [&+li]:border-transparent",
      )}
    >
      <span className="text-note leading-(--lh-caption) font-semibold text-ink">
        {d.label} {d.dayOfMonth}
        {d.isPast && <span className="sr-only"> (past)</span>}
      </span>
      {d.isToday && <span className="self-start rounded bg-forest px-1.5 text-white">Today</span>}
      {d.events.map((e) => (
        <span key={e.text} className="text-ink">
          {e.text}
        </span>
      ))}
    </li>
  );
}

function Days({ calendar, now }: { calendar: WeekCalendar; now: Date }) {
  const unplaced = unplacedWaivers(calendar);
  return (
    <>
      <div tabIndex={0} role="region" aria-label="Days of the week" className="-mr-[var(--page-pad)] relative overflow-x-auto md:mr-0">
        <ol className="grid grid-cols-[repeat(7,104px)] md:grid-cols-7">
          {buildStrip(now, calendar).map((d) => (
            <Day key={d.day} d={d} />
          ))}
        </ol>
      </div>
      {unplaced.length > 0 && <p className="measure mt-2 text-caption text-muted">Not available: {unplaced.join("; ")}.</p>}
      {stripNotes(now, calendar).map((n) => (
        <p key={n} role="status" className="measure mt-2 text-caption text-warning">
          {n}
        </p>
      ))}
    </>
  );
}

type Props = { state: ApiState<WeekCalendar>; now: Date };

/** "The week", Tuesday to Monday: today tinted, waiver clears, the injury report and kickoffs. Scrolls sideways on phones;
 * the notes on times sit under "How this is calculated", the waivers it cannot place on a day under the strip. */
export function WeekStrip({ state, now }: Props) {
  return (
    <Section title="The week" howCalculated={METHOD}>
      {state.kind === "error" ? (
        <p role="alert" className="text-caption text-warning">
          The week calendar did not load, so deadlines are not shown: {state.error.message}
        </p>
      ) : (
        <ApiBoundary state={state}>{(calendar) => <Days calendar={calendar} now={now} />}</ApiBoundary>
      )}
    </Section>
  );
}
