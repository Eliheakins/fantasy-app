import { type ReactNode, useId, useState } from "react";
import { accentLinkClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

/** A section heading's type, for a heading that is not a Section's or SectionHead's (a card in a panel, a compare column). */
export const sectionHeadingClass = "text-section font-semibold";
const sectionCaptionClass = "measure mt-0.5 text-note text-muted";

type HeadProps = {
  title: string;
  caption?: ReactNode;
  id?: string;
  level?: 2 | 3;
  /** The action and the method link on the right of the row (under the heading on phones). */
  children?: ReactNode;
};

/** A section's heading row: heading and one-line caption, then `children`, with Section's spacing under it. A block
 * inside another panel, which cannot be a Section (a key panel's halves), uses it on its own. */
export function SectionHead({ title, caption, id, level = 2, children }: HeadProps) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <div className="mb-2.5 flex flex-col items-start gap-1 md:mb-3.5 md:flex-row md:items-end md:gap-x-4">
      <div className="min-w-0 md:mr-auto">
        <Heading id={id} className={level === 3 ? "text-heading font-semibold" : sectionHeadingClass}>
          {title}
        </Heading>
        {caption && <p className={sectionCaptionClass}>{caption}</p>}
      </div>
      {children}
    </div>
  );
}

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
  /** An anchor for a link to this section (the stash table, from the open IR note). */
  id?: string;
};

/** A page section: heading row (heading and caption, then the action and the method link), then the content.
 * Spacing and rules between sections live in `.page-part` (styles/page.css). */
export function Section({ title, caption, howCalculated, action, children, level = 2, variant = "open", id: anchor }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <section id={anchor} aria-labelledby={id} className={cn("page-part", variant === "key" && "key-panel")}>
      <SectionHead id={id} title={title} caption={caption} level={level}>
        {action && <div className="shrink-0 text-note leading-(--lh-body) whitespace-nowrap">{action}</div>}
        {howCalculated && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? `${id}-method` : undefined}
            onClick={() => setOpen((o) => !o)}
            className={cn(accentLinkClass, "-my-3 shrink-0")}
          >
            How this is calculated
          </button>
        )}
      </SectionHead>
      {howCalculated && open && (
        <div id={`${id}-method`} className="measure mb-3 rounded-lg border border-line p-3 text-caption text-muted">
          {howCalculated}
        </div>
      )}
      {children}
    </section>
  );
}
