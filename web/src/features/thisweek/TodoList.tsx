import { Link } from "react-router";
import { EffectText } from "@/features/effects/EffectText";
import { ExternalLink } from "@/components/ExternalLink";
import { chipClass, rowRuleClass, warnChipClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { FILL_IN_LABEL, NO_FILL_IN, type Todo } from "./todos";
import { dayLabel } from "./weekLogic";

const deadlineText = (todo: Todo): string | null => (todo.deadlineDay === null ? null : `by ${dayLabel(todo.deadlineDay)}`);

function FillIns({ fillIns }: { fillIns: readonly string[] }) {
  if (fillIns.length === 0) return <p className="text-caption text-muted">{NO_FILL_IN}</p>;
  return (
    <div className="text-caption">
      <p className="text-muted">{FILL_IN_LABEL}</p>
      <ul className="list-disc pl-5">
        {fillIns.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
    </div>
  );
}

/** One to-do: the action in bold with its reason under it, the league and deadline chips, the effect, and Sleeper. */
function TodoRow({ todo: t, n }: { todo: Todo; n: number }) {
  const due = deadlineText(t);
  return (
    <li
      className={cn(
        rowRuleClass,
        "grid grid-cols-[20px_minmax(0,1fr)] items-baseline gap-x-2.5 gap-y-1 py-3.5 first:pt-1 md:grid-cols-[24px_minmax(0,1fr)_auto_auto] md:gap-x-4",
      )}
    >
      <span aria-hidden className="text-caption text-muted tabular-nums">
        {n}
      </span>
      <div className="min-w-0">
        <Link
          to={t.href}
          className="inline-flex min-h-[44px] items-center font-semibold text-ink underline-offset-2 hover:underline md:min-h-0"
        >
          {t.title}
        </Link>
        {t.detail && <p className="text-note text-muted">{t.detail}</p>}
        {t.fillIns && <FillIns fillIns={t.fillIns} />}
      </div>
      <div className="col-start-2 flex flex-wrap gap-1.5 md:row-start-2">
        <span className={chipClass}>{t.leagueName}</span>
        {due && <span className={warnChipClass}>{due}</span>}
      </div>
      <div className="col-start-2 text-caption md:col-start-3 md:row-start-1">
        <EffectText todo={t} />
      </div>
      {t.sleeperUrl && (
        <div className="col-start-2 -my-3 md:col-start-4 md:row-start-1">
          <ExternalLink href={t.sleeperUrl}>
            <span className="sr-only">Open {t.leagueName} in</span> Sleeper
          </ExternalLink>
        </div>
      )}
    </li>
  );
}

/** The to-dos of every league, in the order given (see useTodos), each with where to act. */
export function TodoList({ todos }: { todos: readonly Todo[] }) {
  if (todos.length === 0) return <p className="text-body">Nothing needs doing in either league right now.</p>;
  return (
    <ol>
      {todos.map((t, i) => (
        <TodoRow key={t.id} todo={t} n={i + 1} />
      ))}
    </ol>
  );
}
