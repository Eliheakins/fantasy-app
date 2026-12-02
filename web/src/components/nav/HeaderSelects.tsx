import { useId, useState } from "react";
import { useLocation } from "react-router";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLeague } from "@/lib/league";
import { mine } from "@/lib/odds";
import { useTeam } from "@/lib/teamContext";
import { cn } from "@/lib/utils";
import { FIRST_WEEK, LAST_WEEK, useWeek } from "@/lib/week";
import { teamLabel } from "@/lib/who";
import { pagePath, WEEK_PATHS } from "@/nav";

/** Where a header control sits: on the Forest band (md up) or in the phone sheet. */
export type Tone = "band" | "sheet";

const WEEKS = Array.from({ length: LAST_WEEK - FIRST_WEEK + 1 }, (_, i) => i + FIRST_WEEK);
const TRIGGER: Record<Tone, string> = {
  // a 32 px darker-green pill on the Forest band
  band: "min-w-32 border-chrome-field-line bg-chrome-tabs text-caption text-white shadow-none hover:bg-focus [&_svg]:text-chrome-text",
  // a full-width 44 px field in the phone sheet
  sheet: "w-full data-[size=sm]:min-h-[44px]",
};

/** Whose team the pages show: mine (the default, nothing in the URL) or another in the league. */
export function TeamSelect({ tone }: { tone: Tone }) {
  const { team, teams, setTeam } = useTeam();
  const myRosterId = mine(teams)?.roster_id ?? null;
  return (
    <Select
      value={String(team ?? myRosterId ?? "")}
      onValueChange={(id) => setTeam(Number(id) === myRosterId ? null : Number(id))}
      disabled={teams.length === 0}
    >
      <SelectTrigger aria-label="View team" size="sm" className={cn(TRIGGER[tone], tone === "band" && "max-w-72")}>
        <SelectValue placeholder="Team" />
      </SelectTrigger>
      <SelectContent>
        {teams.map((t) => (
          <SelectItem key={t.roster_id} value={String(t.roster_id)}>
            {teamLabel(t)}
            {t.is_me ? " (My team)" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const CURRENT_WEEK_HINT = "This page shows the current week";

/** The global ?week=, usable only on the pages that follow it (WEEK_PATHS). Elsewhere it stays focusable but
 * aria-disabled and never opens, so a keyboard or screen-reader user still reaches the hint that says why. */
export function WeekSelect({ tone }: { tone: Tone }) {
  const { leagues } = useLeague();
  const { week, setWeek } = useWeek();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const hintId = useId();
  const ready = leagues.kind === "ready";
  const unavailable = ready && !WEEK_PATHS.includes(pagePath(pathname));
  // a click while unavailable is never stored, and a menu left open closes when the page stops following ?week=
  if (open && unavailable) setOpen(false);
  return (
    <>
      <Select
        value={ready ? String(week) : ""}
        onValueChange={(w) => !unavailable && setWeek(Number(w))}
        open={open}
        onOpenChange={(next) => setOpen(next && !unavailable)}
        disabled={!ready}
      >
        <SelectTrigger
          aria-label="Choose week"
          aria-disabled={unavailable || undefined}
          aria-describedby={unavailable ? hintId : undefined}
          title={unavailable ? CURRENT_WEEK_HINT : undefined}
          size="sm"
          className={TRIGGER[tone]}
        >
          <SelectValue placeholder="Week" />
        </SelectTrigger>
        <SelectContent>
          {WEEKS.map((w) => (
            <SelectItem key={w} value={String(w)}>
              Week {w}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {unavailable && (
        <span id={hintId} className="sr-only">
          {CURRENT_WEEK_HINT}
        </span>
      )}
    </>
  );
}
