import { useLocation } from "react-router";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLeague } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";
import { cn } from "@/lib/utils";
import { FIRST_WEEK, LAST_WEEK, useWeek } from "@/lib/week";
import { pagePath, WEEK_PATHS } from "@/nav";

type Tone = "band" | "sheet";

const WEEKS = Array.from({ length: LAST_WEEK - FIRST_WEEK + 1 }, (_, i) => i + FIRST_WEEK);
const TRIGGER: Record<Tone, string> = {
  // a 32 px darker-green pill on the Forest band
  band: "min-w-32 border-chrome-line bg-chrome-tabs text-caption text-white shadow-none hover:bg-focus [&_svg]:text-chrome-text",
  // a full-width 44 px field in the phone sheet
  sheet: "w-full data-[size=sm]:min-h-[44px]",
};

/** Whose team the pages show: mine (the default, nothing in the URL) or another in the league. */
export function TeamSelect({ tone }: { tone: Tone }) {
  const { team, teams, setTeam } = useTeam();
  const mine = teams.find((t) => t.is_me)?.roster_id ?? null;
  return (
    <Select
      value={String(team ?? mine ?? "")}
      onValueChange={(id) => setTeam(Number(id) === mine ? null : Number(id))}
      disabled={teams.length === 0}
    >
      <SelectTrigger aria-label="View team" size="sm" className={cn(TRIGGER[tone], tone === "band" && "max-w-72")}>
        <SelectValue placeholder="Team" />
      </SelectTrigger>
      <SelectContent>
        {teams.map((t) => (
          <SelectItem key={t.roster_id} value={String(t.roster_id)}>
            {t.team_name ?? `Team ${t.roster_id}`}
            {t.is_me ? " (My team)" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The global ?week=, enabled only on the pages that follow it (WEEK_PATHS). */
export function WeekSelect({ tone }: { tone: Tone }) {
  const { leagues } = useLeague();
  const { week, setWeek } = useWeek();
  const { pathname } = useLocation();
  const followsWeek = WEEK_PATHS.includes(pagePath(pathname));
  const ready = leagues.kind === "ready";
  const hint = followsWeek ? undefined : "This page shows the current week";
  return (
    <Select value={ready ? String(week) : ""} onValueChange={(w) => setWeek(Number(w))} disabled={!ready || !followsWeek}>
      <SelectTrigger aria-label="Choose week" title={hint} aria-description={hint} size="sm" className={TRIGGER[tone]}>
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
  );
}
