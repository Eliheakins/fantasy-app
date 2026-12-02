import { RootFor } from "./RootFor";
import { WhatYouNeed } from "./WhatYouNeed";

/** The League overview's key panel: what you need from your next games beside who to root for this week; stacked on
 * phones with a rule between. */
export function NeedAndRoot() {
  return (
    <section aria-label="What you need and who to root for" className="page-part key-panel grid md:grid-cols-[3fr_2fr]">
      <div className="min-w-0 md:pr-7">
        <WhatYouNeed />
      </div>
      <div className="mt-4 min-w-0 border-t border-panel-line pt-4 md:mt-0 md:border-t-0 md:border-l md:pt-0 md:pl-7">
        <RootFor />
      </div>
    </section>
  );
}
