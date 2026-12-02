import type { ReactNode } from "react";

export type Stat = { label: string; value: ReactNode; sub?: ReactNode };

type Props = { items: readonly Stat[] };

/** A row of key numbers split by thin rules; a 2x2 grid on phones and inside a Pair (`.stat-strip` in index.css).
 * A description list, so each label is read with its value and sub-line. */
export function StatStrip({ items }: Props) {
  return (
    <dl className="stat-strip">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col gap-0.5">
          <dt className="text-caption text-muted">{item.label}</dt>
          <dd className="font-serif text-[26px] leading-8 font-semibold tabular-nums md:text-[30px] md:leading-9">{item.value}</dd>
          {item.sub && <dd className="text-caption text-muted">{item.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}
