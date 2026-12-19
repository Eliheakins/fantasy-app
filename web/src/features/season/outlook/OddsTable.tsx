import { oddsPercent } from "@/lib/odds";
import { WinBar, formatNumber } from "@/viz";
import { rankOdds } from "./logic";
import { type Column, ResponsiveTable } from "@/components/ResponsiveTable";
import type { SeasonOddsRow } from "@/lib/outlookTypes";
import type { Who } from "@/lib/who";

function columns(who: Who, playoffs: boolean): Column<SeasonOddsRow>[] {
  const marker = who.name ? "(viewed)" : "(you)";
  const team: Column<SeasonOddsRow> = {
    label: "Team",
    role: "primary",
    render: (r) => (r.is_me ? `${r.team_name} ${marker}` : r.team_name),
  };
  if (playoffs) return [team, { label: "Win title", render: (r) => <WinBar fraction={r.p_title} tone={r.is_me ? "mine" : "other"} /> }];
  return [
    team,
    { label: "Make playoffs", render: (r) => <WinBar fraction={r.p_playoffs} tone={r.is_me ? "mine" : "other"} /> },
    { label: "Win title", numeric: true, render: (r) => oddsPercent(r.p_title) },
    { label: "First-round bye", numeric: true, render: (r) => oddsPercent(r.p_bye) },
    { label: "Expected wins", numeric: true, render: (r) => formatNumber(r.exp_wins) },
  ];
}

/** Every team's season odds; in the playoffs only the title chance, ranked by it. */
export function OddsTable({ rows, who, playoffs = false }: { rows: readonly SeasonOddsRow[]; who: Who; playoffs?: boolean }) {
  return (
    <ResponsiveTable
      caption={`Season odds by team, ranked by chance to ${playoffs ? "win the title" : "make the playoffs"}`}
      columns={columns(who, playoffs)}
      rows={rankOdds(rows, playoffs ? "p_title" : "p_playoffs")}
      rowKey={(r) => String(r.roster_id)}
      isStrong={(r) => r.is_me}
    />
  );
}
