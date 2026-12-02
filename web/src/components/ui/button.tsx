import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type ButtonProps = ComponentProps<"button"> & {
  /** bare: no fill or text colour of its own, for a trigger styled by where it sits. chrome: a pill on the Forest band. */
  variant?: "default" | "outline" | "ghost" | "bare" | "chrome";
  size?: "default" | "sm";
};

/** 44 px tall on small screens, compact from md up. */
export function Button({ className, variant = "default", size = "default", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center rounded-full font-medium transition-colors",
        "disabled:pointer-events-none",
        variant === "default" && "bg-focus text-white hover:bg-forest",
        variant === "outline" && "border border-panel-line bg-surface text-ink hover:border-focus",
        variant === "ghost" && "text-muted hover:bg-panel hover:text-ink",
        variant === "chrome" && "border border-chrome-line bg-chrome-tabs text-chrome-text hover:bg-focus hover:text-white",
        size === "sm" ? "min-h-11 px-3 py-1 text-caption md:min-h-8" : "min-h-11 px-4 py-2 text-body md:min-h-9",
        className,
      )}
      {...props}
    />
  );
}
