import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  /** Accessible name of the group. */
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
};

/** One choice out of a few, as pills in one white capsule (radio semantics, arrow keys move). Scrolls sideways when it
 * is wider than the screen. Clicking the chosen pill again keeps it. */
export function Segmented<T extends string>({ label, options, value, onChange, className }: Props<T>) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        const hit = options.find((o) => o.value === next);
        if (hit) onChange(hit.value);
      }}
      className={cn(
        "inline-flex max-w-full justify-start gap-0 relative overflow-x-auto rounded-full border border-panel-line bg-surface p-0.5 [scrollbar-width:none]",
        className,
      )}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className="shrink-0 border-transparent focus-visible:outline-offset-[-2px] data-[state=off]:hover:border-transparent data-[state=off]:hover:bg-panel"
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
