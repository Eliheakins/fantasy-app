import { type ReactNode, useId, useState } from "react";
import { linkButtonClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

/** A section heading and its one-line caption, for a block that sits inside another panel and so cannot be a Section. */
export const sectionHeadingClass = "text-section font-semibold";
export const sectionCaptionClass = "measure mt-0.5 text-note text-muted";

type Props = {
  title: string;
  /** One line under the heading, capped at the reading measure. */
  caption?: ReactNode;
  /** Longer method text, folded under a 44 px "How this is calculated" disclosure. */
  howCalculated?: ReactNode;
  /** A link or button on the right of the heading row (under the heading on phones). */
  action?: ReactNode;
  children: ReactNode;
  /** Heading level; 3 where the section sits under an h2 (a compare column). */
  level?: 2 | 3;
  /** open: a page section, ruled off from the one before. key: the page's one green panel, holding the thing to act on. */
  variant?: "open" | "key";
  /** An anchor for a link to this section (`/admin#warnings`). */
  id?: string;
};

/** A page section: heading row (heading and caption, then the action and the method link), then the content.
 * Spacing and rules between sections live in `.page-part` (index.css). */
export function Section({ title, caption, howCalculated, action, children, level = 2, variant = "open", id: anchor }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section id={anchor} aria-labelledby={id} className={cn("page-part", variant === "key" && "key-panel")}>
      <div className="mb-2.5 flex flex-col items-start gap-1 md:mb-3.5 md:flex-row md:items-end md:gap-x-4">
        <div className="min-w-0 md:mr-auto">
          <Heading id={id} className={level === 3 ? "text-heading font-semibold" : sectionHeadingClass}>
            {title}
          </Heading>
          {caption && <p className={sectionCaptionClass}>{caption}</p>}
        </div>
        {action && <div className="shrink-0 text-note leading-(--lh-body) whitespace-nowrap">{action}</div>}
        {howCalculated && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? `${id}-method` : undefined}
            onClick={() => setOpen((o) => !o)}
            className={cn(linkButtonClass, "-my-3 shrink-0 text-note leading-(--lh-body) text-focus underline-offset-2 hover:text-forest")}
          >
            How this is calculated
          </button>
        )}
      </div>
      {howCalculated && open && (
        <div id={`${id}-method`} className="measure mb-3 rounded-lg border border-line p-3 text-caption text-muted">
          {howCalculated}
        </div>
      )}
      {children}
    </section>
  );
}
