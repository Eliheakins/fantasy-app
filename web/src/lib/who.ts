import { useLocation } from "react-router";
import { possessive } from "@/lib/text";
import { type TeamRow, useTeam } from "@/lib/teamContext";
import { isHome } from "@/nav";

/** Wording for the team on screen: "you" for mine, the team name when another team is viewed. */
export type Who = { name: string | null; you: string; your: string };

export function whoFor(viewedName: string | null): Who {
  return viewedName === null
    ? { name: null, you: "you", your: "your" }
    : { name: viewedName, you: viewedName, your: possessive(viewedName) };
}

export function useWho(): Who {
  // a blank name reads as "your", like no name
  return whoFor(useTeam().viewed?.team_name || null);
}

/** A team's name, or "Team 3" when Sleeper gave none. */
export const teamLabel = (team: Pick<TeamRow, "team_name" | "roster_id">): string => team.team_name ?? `Team ${team.roster_id}`;

/** The viewed team, except on Home: Home covers both leagues, so a team left in the URL is not the one shown. */
export function useShownTeam(): TeamRow | null {
  const { viewed } = useTeam();
  return isHome(useLocation().pathname) ? null : viewed;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
