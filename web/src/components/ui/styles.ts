/** Shared class strings for text that repeats across pages; compose extras with `cn(eyebrowClass, "mb-1")`. */

/** The Forest caps label: the eyebrow over a page's h1 and the small control and panel headings. */
export const eyebrowClass = "text-caption font-semibold uppercase tracking-wide text-focus";

/** A table's header row: a 1 px Forest rule under small muted labels (cells add `font-medium`). */
export const tableHeadRowClass = "border-b border-forest text-left text-caption text-muted";

/** A text link (or a button that reads as one) with a 44 px touch height. */
export const linkButtonClass = "inline-flex min-h-[44px] items-center underline";

/** `linkButtonClass` inside dense rows: a closer underline, and the 44 px height only below lg. */
export const compactLinkClass = `${linkButtonClass} underline-offset-2 lg:min-h-0`;

/** A small rounded tag: a league, a game's status ("Final"), an action's kind ("Waiver"). */
export const chipClass = "inline-block whitespace-nowrap rounded-full border border-panel-line bg-surface px-2 text-caption text-ink";

/** A chip that flags something to act on: a deadline, a Bye or Weak slot. */
export const warnChipClass =
  "inline-block whitespace-nowrap rounded-full border border-warning-edge bg-warning-bg px-2 text-caption text-warning";
