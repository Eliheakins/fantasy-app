import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = {
  /** What a screen reader calls the region: the table's caption or the strip's name. */
  label: string;
  children: ReactNode;
  /** On phones, run to the screen's right edge, so a wide strip shows that it continues. */
  bleed?: boolean;
  className?: string;
};

/** A box that scrolls sideways when its content is wider than the page; focusable, so a keyboard can scroll it. */
export function ScrollRegion({ label, children, bleed = false, className }: Props) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className={cn("relative overflow-x-auto", bleed && "-mr-(--page-pad) md:mr-0", className)}
    >
      {children}
    </div>
  );
}
