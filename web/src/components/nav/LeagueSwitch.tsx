import { useLocation } from "react-router";
import type { League } from "@/api/types";
import { isPending } from "@/api/envelope";
import { RadioGroup } from "@/components/RadioGroup";
import { useLeague } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";
import { cn } from "@/lib/utils";
import { isHome } from "@/nav";
import type { Tone } from "./HeaderSelects";

/** What the league control shows. `name` is the selected league's name, or its key when Sleeper gave none, so the
 * chip, the sheet and the switch read the same. An error or no_data list is "error": the shell says so
 * (`NoLeaguesNotice`). */
type LeagueChoice =
  | { mode: "loading" | "error" | "none" | "both" }
  | { mode: "one"; name: string }
  | { mode: "switch"; name: string; list: readonly League[]; league: string; choose: (key: string) => void };

/** The league control's state; `choose` selects a league and drops the viewed team (roster ids belong to one league). */
export function useLeagueChoice(): LeagueChoice {
  const { leagues, league, setLeague } = useLeague();
  const { setTeam } = useTeam();
  const { pathname } = useLocation();
  if (isPending(leagues)) return { mode: "loading" };
  if (leagues.kind !== "ready") return { mode: "error" };
  const list = leagues.data;
  const row = list.find((l) => l.league_key === league);
  if (!row || league === null) return { mode: "none" };
  const name = row.name ?? row.league_key;
  if (list.length === 1) return { mode: "one", name };
  if (isHome(pathname)) return { mode: "both" };
  const choose = (key: string) => {
    setLeague(key);
    setTeam(null);
  };
  return { mode: "switch", name, list, league, choose };
}

const TEXT: Record<Tone, string> = {
  band: "text-note leading-(--lh-body) font-semibold text-white",
  sheet: "text-body font-semibold text-ink",
};

// The focus ring is drawn inside in the option's own text colour (outline-current), which is 4.5:1 or better on every
// option fill: forest on mint and light green on forest (band), white on forest and ink on white (sheet). `!` beats
// the unlayered white ring of `.on-chrome` (index.css). The band's 32 px options get a 44 px hit area from `after:`,
// so the label clips sideways only (overflow-x-clip) and the pill rounds its end options instead of clipping them.
const optionClass = (tone: Tone) => (selected: boolean) =>
  cn(
    "relative min-w-0 overflow-x-clip px-3 text-ellipsis whitespace-nowrap first:rounded-l-full last:rounded-r-full",
    "focus-visible:outline-current! focus-visible:-outline-offset-2",
    tone === "band"
      ? "min-h-8 text-note leading-(--lh-body) after:absolute after:inset-x-0 after:-inset-y-[6px]"
      : "min-h-[44px] flex-1 text-body",
    selected && "font-semibold",
    tone === "band" && (selected ? "bg-chrome-accent text-forest" : "text-chrome-text hover:text-white"),
    tone === "sheet" && (selected ? "bg-forest text-white" : "text-ink"),
  );

/** The league switch: a segmented pill of each league's full name, on the header band or in the phone sheet. Switching
 * keeps the page and sub-tab. One league is plain text; Home reads "Both leagues". */
export function LeagueSwitch({ tone }: { tone: Tone }) {
  const choice = useLeagueChoice();
  switch (choice.mode) {
    case "none":
    case "error":
      return null;
    case "loading":
      return (
        <span className={cn("inline-block h-8 rounded-full", tone === "band" ? "w-[300px] bg-chrome-tabs" : "w-full bg-panel")}>
          <span className="sr-only">Loading leagues</span>
        </span>
      );
    case "both":
      return <span className={cn(TEXT[tone], tone === "band" && "text-chrome-text")}>Both leagues</span>;
    case "one":
      return <span className={cn(TEXT[tone], "truncate")}>{choice.name}</span>;
    case "switch":
      return (
        <RadioGroup
          label="League"
          options={choice.list.map((l) => ({ key: l.league_key, label: l.name ?? l.league_key }))}
          value={choice.league}
          onChange={choice.choose}
          className={cn("flex min-w-0 rounded-full border", tone === "band" ? "border-chrome-accent" : "w-full border-forest")}
          optionClassName={optionClass(tone)}
        />
      );
  }
}
