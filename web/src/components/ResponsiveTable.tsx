import type { ReactNode } from "react";
import { type Breakpoint, useMinWidth } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import { tableHeadRowClass } from "@/components/ui/styles";

/** primary: the row's identity (the row header, the stacked row's title). With no primary flag, column 1 is primary. */
export type Column<T> = { label: string; render: (row: T) => ReactNode; numeric?: boolean; role?: "primary" };

type Props<T> = {
  caption: string;
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string;
  /** Emphasised row (my team); the caller also puts a text marker in a cell. */
  isStrong?: (row: T) => boolean;
  /** Width at which a wide table takes over from stacked rows. */
  breakpoint?: Breakpoint;
};

type FormProps<T> = Omit<Props<T>, "breakpoint">;

/** Tables with more columns than this stack on phones; narrower ones fit as they are. */
const MAX_PHONE_COLUMNS = 3;
/** Row rule on the page; `.key-panel .border-track` turns it panel-line inside the key panel. */
const rowRuleClass = "border-b border-track last:border-b-0";

function primaryIndex<T>(columns: readonly Column<T>[]): number {
  const flagged = columns.findIndex((c) => c.role === "primary");
  return flagged === -1 ? 0 : flagged;
}

function TableForm<T>({ caption, columns, rows, rowKey, isStrong }: FormProps<T>) {
  const head = primaryIndex(columns);
  const align = (c: Column<T>, ci: number) => c.numeric && ci !== head && "text-right tabular-nums whitespace-nowrap";
  // The scroller reaches into the margin by my row's bleed (bar included) and pads it back, so the bar is not clipped.
  return (
    <div className="-mx-3 relative overflow-x-auto px-3 md:-mx-4 md:px-4" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full text-body">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className={tableHeadRowClass}>
            {columns.map((c, ci) => (
              <th key={c.label} scope="col" className={cn("px-3 font-medium whitespace-nowrap first:pl-0 last:pr-0", align(c, ci))}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey(row, i)} className={cn(rowRuleClass, isStrong?.(row) && "mine-row")}>
              {columns.map((c, ci) => {
                const cls = cn("px-3 align-top first:pl-0 last:pr-0", align(c, ci));
                return ci === head ? (
                  <th key={c.label} scope="row" className={cn(cls, "text-left [font-weight:inherit] text-ink")}>
                    {c.render(row)}
                  </th>
                ) : (
                  <td key={c.label} className={cls}>
                    {c.render(row)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StackedRows<T>({ caption, columns, rows, rowKey, isStrong }: FormProps<T>) {
  const head = columns[primaryIndex(columns)];
  const rest = columns.filter((c) => c !== head);
  return (
    <ul aria-label={caption}>
      {rows.map((row, i) => (
        <li key={rowKey(row, i)} className={cn(rowRuleClass, "py-3", isStrong?.(row) && "mine-row")}>
          <p className="text-[14.5px] font-semibold">{head?.render(row)}</p>
          <dl className="mt-1.5 grid grid-cols-3 gap-x-3.5 gap-y-1.5">
            {rest.map((c) => (
              <div key={c.label} className="min-w-0">
                <dt className="text-[11px] leading-4 font-normal text-muted">{c.label}</dt>
                <dd className={cn(c.numeric && "tabular-nums")}>{c.render(row)}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

/** The one wide-table pattern: a real table from the breakpoint up; below it, a table of more than three columns
 * becomes stacked rows (title, then every other value labelled, three across). */
export function ResponsiveTable<T>({ breakpoint = "md", ...props }: Props<T>) {
  const wide = useMinWidth(breakpoint);
  return wide || props.columns.length <= MAX_PHONE_COLUMNS ? <TableForm {...props} /> : <StackedRows {...props} />;
}
