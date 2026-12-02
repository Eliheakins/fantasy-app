import { type KeyboardEvent, useRef } from "react";
import { cn } from "@/lib/utils";

type Option<K extends string> = { key: K; label: string };

/** pill: separate pills that wrap, forest when selected. capsule: pills in one white capsule that scrolls sideways when
 * it is wider than the screen. */
type Look = "pill" | "capsule";

type Props<K extends string> = {
  label: string;
  options: readonly Option<K>[];
  value: K;
  onChange: (key: K) => void;
  /** A preset look; leave it out to style the group with `className` and `optionClassName` alone. */
  look?: Look;
  className?: string;
  optionClassName?: (selected: boolean) => string;
};

const GROUP_CLASS: Record<Look, string> = {
  pill: "flex flex-wrap gap-2",
  capsule:
    "relative inline-flex max-w-full items-center overflow-x-auto rounded-full border border-panel-line bg-surface p-0.5 [scrollbar-width:none]",
};

const OPTION_CLASS: Record<Look, (selected: boolean) => string> = {
  pill: (selected) =>
    cn(
      "rounded-full border px-4 text-body",
      selected ? "border-forest bg-forest font-semibold text-white" : "border-panel-line bg-surface text-forest hover:border-forest",
    ),
  capsule: (selected) =>
    cn(
      "inline-flex shrink-0 items-center justify-center rounded-full border px-3 text-body font-medium transition-colors focus-visible:outline-offset-[-2px] md:min-h-9",
      selected ? "border-forest bg-forest text-white" : "border-transparent text-forest hover:bg-panel",
    ),
};

/** ARIA radio group: one tab stop (the selected radio, or the first when none is), arrow keys move and select. Clicking
 * the chosen option again keeps it. */
export function RadioGroup<K extends string>({ label, options, value, onChange, look, className, optionClassName }: Props<K>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // a value that matches no option (nothing chosen yet) still leaves the group one tab stop
  const tabStop = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const move = (from: number, step: number) => {
    const next = (from + step + options.length) % options.length;
    const target = options[next];
    if (!target) return;
    onChange(target.key);
    refs.current[next]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") move(i, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") move(i, -1);
    else return;
    e.preventDefault();
  };
  const optionClass = optionClassName ?? (look ? OPTION_CLASS[look] : undefined);
  return (
    <div role="radiogroup" aria-label={label} className={cn(look && GROUP_CLASS[look], className)}>
      {options.map((o, i) => (
        <button
          key={o.key}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.key === value}
          tabIndex={i === tabStop ? 0 : -1}
          onClick={() => {
            if (o.key !== value) onChange(o.key);
          }}
          onKeyDown={(e) => onKeyDown(e, i)}
          className={cn("min-h-[44px]", optionClass?.(o.key === value))}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
