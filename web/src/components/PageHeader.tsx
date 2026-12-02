import type { ReactNode } from "react";
import { eyebrowClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

export const PAGE_HEADING_ID = "page-heading";

type Props = {
  /** Text, or text with an inline Explain for the page's key number. */
  title: ReactNode;
  /** Forest-toned caps line above the h1: "page · week · context". */
  eyebrow?: string;
  /** One sentence under the h1 with the key number and its effect. */
  answer?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** A sub-tab that opens directly on its first section: the h1 is there for screen readers and focus only. */
  visuallyHidden?: boolean;
  /** A page part like the sections under it, so the first section is ruled off from the header (Admin, Scores). */
  ruled?: boolean;
};

/** The page's one h1, with the same weight, size (the 28/36 display face) and spacing everywhere. Focus lands here on
 * navigation. */
export function PageHeader({ title, eyebrow, answer, subtitle, actions, visuallyHidden = false, ruled = false }: Props) {
  if (visuallyHidden) {
    return (
      <h1 id={PAGE_HEADING_ID} tabIndex={-1} className="sr-only">
        {title}
      </h1>
    );
  }
  return (
    <div className={cn("mb-8", ruled && "page-part")}>
      {eyebrow && <p className={cn("mb-1", eyebrowClass)}>{eyebrow}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id={PAGE_HEADING_ID} tabIndex={-1} className="text-display font-semibold text-ink outline-none">
          {title}
        </h1>
        {actions}
      </div>
      {answer && <p className="measure mt-1 text-body text-label">{answer}</p>}
      {subtitle && <p className="measure mt-1 text-caption text-muted">{subtitle}</p>}
    </div>
  );
}
