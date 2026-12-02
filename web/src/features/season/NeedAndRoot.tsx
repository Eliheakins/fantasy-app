import { RootFor } from "./RootFor";
import { WhatYouNeed } from "./WhatYouNeed";

/** The League overview's key panel: what you need from your next games beside who to root for this week; stacked on
 * phones with a rule between. */
export function NeedAndRoot() {
  return (
    <section aria-label="What you need and who to root for" className="page-part key-panel panel-split md:grid-cols-[3fr_2fr]">
      <WhatYouNeed />
      <RootFor />
    </section>
  );
}
