import { useLocation } from "react-router";
import { isPending } from "@/api/envelope";
import { RadioGroup } from "@/components/RadioGroup";
import { useLeague } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";
import { cn } from "@/lib/utils";
import { isHome } from "@/nav";

type Tone = "band" | "sheet";
type Mode = "loading" | "none" | "both" | "one" | "switch";

/** What the league control shows: a placeholder while the list loads, "Both leagues" on Home, one league's name, or
 * a switch; `choose` selects a league and drops the viewed team (roster ids belong to one league). */
export function useLeagueChoice() {
  const { leagues, league, setLeague } = useLeague();
  const { setTeam } = useTeam();
  const { pathname } = useLocation();
  const list = leagues.kind === "ready" ? leagues.data : [];
  const name = list.find((l) => l.league_key === league)?.name ?? null;
  const mode: Mode = isPending(leagues)
    ? "loading"
    : list.length === 0
      ? "none"
      : list.length === 1
        ? "one"
        : isHome(pathname)
          ? "both"
          : "switch";
  const choose = (key: string) => {
    setLeague(key);
    setTeam(null);
  };
  return { mode, list, league, name, choose };
}

const TEXT: Record<Tone, string> = {
  band: "text-[13px] font-semibold text-white",
  sheet: "text-body font-semibold text-ink",
};

const optionClass = (tone: Tone) => (selected: boolean) =>
  cn(
    "min-w-0 truncate px-3 focus-visible:-outline-offset-2",
    tone === "band" ? "min-h-8 text-[13px]" : "min-h-[44px] flex-1 text-body",
    selected && "font-semibold",
    tone === "band" && (selected ? "bg-chrome-accent text-forest" : "text-chrome-text hover:text-white"),
    tone === "sheet" && (selected ? "bg-forest text-white" : "text-ink"),
  );

/** The league switch: a segmented pill of each league's full name, on the header band or in the phone sheet. Switching
 * keeps the page and sub-tab. One league is plain text; Home reads "Both leagues". */
export function LeagueSwitch({ tone }: { tone: Tone }) {
  const { mode, list, league, name, choose } = useLeagueChoice();
  if (mode === "none") return null;
  if (mode === "loading") {
    return (
      <span className={cn("inline-block h-8 rounded-full", tone === "band" ? "w-[300px] bg-chrome-tabs" : "w-full bg-panel")}>
        <span className="sr-only">Loading leagues</span>
      </span>
    );
  }
  if (mode === "both") return <span className={cn(TEXT[tone], tone === "band" && "text-chrome-text")}>Both leagues</span>;
  if (mode === "one") return <span className={cn(TEXT[tone], "truncate")}>{name ?? list[0]?.league_key}</span>;
  return (
    <RadioGroup
      label="League"
      options={list.map((l) => ({ key: l.league_key, label: l.name ?? l.league_key }))}
      value={league ?? ""}
      onChange={choose}
      className={cn("flex min-w-0 overflow-hidden rounded-full border", tone === "band" ? "border-chrome-accent" : "w-full border-forest")}
      optionClassName={optionClass(tone)}
    />
  );
}
