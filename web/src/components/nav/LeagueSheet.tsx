import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { linkButtonClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { isHome } from "@/nav";
import { TeamSelect, WeekSelect } from "./HeaderSelects";
import { LeagueSwitch, useLeagueChoice } from "./LeagueSwitch";
import { useHeaderWarnings, warningLabel, WarningsLink } from "./notices";
import { Sheet } from "./Sheet";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-2">
      <span aria-hidden className="text-caption text-muted">
        {label}
      </span>
      {children}
    </div>
  );
}

/** What the sheet holds: league and team (not on Home, which covers both leagues), week, and, for whoever can act on
 * them, a link to the data warnings. */
function Viewing({ warnings, onLeave }: { warnings: number; onLeave: () => void }) {
  const { pathname } = useLocation();
  const home = isHome(pathname);
  return (
    <>
      {!home && (
        <Row label="League">
          <LeagueSwitch tone="sheet" />
        </Row>
      )}
      {!home && (
        <Row label="Team">
          <TeamSelect tone="sheet" />
        </Row>
      )}
      <Row label="Week">
        <WeekSelect tone="sheet" />
      </Row>
      {warnings > 0 && (
        <p className="mt-2 rounded-lg border border-warning-edge bg-warning-bg px-3 text-warning">
          <WarningsLink count={warnings} className={cn(linkButtonClass, "font-semibold")} onClick={onLeave} />
        </p>
      )}
    </>
  );
}

/** The phone bar's league chip (the league's name, "Both leagues" on Home), with an amber dot when there are data
 * warnings for whoever can act on them; it opens the sheet with the league switch, team, week and the warnings link. */
export function LeagueSheet() {
  const [open, setOpen] = useState(false);
  const choice = useLeagueChoice();
  const warnings = useHeaderWarnings();
  const label = choice.mode === "both" ? "Both leagues" : "name" in choice ? choice.name : "Leagues";
  const trigger = (
    <Button
      size="sm"
      className="relative max-w-[45vw] flex-none gap-0.5 border border-chrome-accent bg-transparent pr-2 pl-3 font-semibold text-chrome-accent after:absolute after:-inset-y-[8px] after:inset-x-0 hover:bg-transparent aria-expanded:bg-chrome-accent aria-expanded:text-forest min-h-[28px]"
    >
      <span className="truncate">{label}</span>
      <span className="sr-only">, league settings</span>
      {warnings > 0 && (
        <>
          <span data-notice-dot aria-hidden className="ml-1 size-2.5 flex-none rounded-full border-2 border-forest bg-warning-edge" />
          <span className="sr-only">, {warningLabel(warnings)}</span>
        </>
      )}
      <ChevronDown aria-hidden size={16} className="flex-none" />
    </Button>
  );
  return (
    <Sheet title="Viewing" trigger={trigger} open={open} onOpenChange={setOpen}>
      <Viewing warnings={warnings} onLeave={() => setOpen(false)} />
    </Sheet>
  );
}
