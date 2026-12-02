import { possessive } from "@/lib/text";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Section } from "@/components/Section";
import { StatStrip } from "@/components/StatStrip";
import { barFraction } from "@/features/season/league/logic";
import { HBar } from "@/features/season/league/PowerRankings";
import { useLeagueApi } from "@/lib/league";
import { useTeam } from "@/lib/teamContext";
import { rankText, sortByPosition, strengthStats } from "./strength";

const STRENGTH_METHOD =
  "Points a week the best lineup gains over a stand-in free agent at each position. The stand-in is the third-best or so free agent at the position, since the top ones are the adds. Thin positions are where an add helps; deep ones are where a trade can come from. Bars start at 0 and scale to the biggest position.";

/** "Where your roster is strong or thin", with the viewed team's name when it is not mine. */
function useStrengthTitle(): string {
  const { viewed } = useTeam();
  const owner = viewed?.team_name ? possessive(viewed.team_name) : "your";
  return `Where ${owner} roster is strong or thin`;
}

/** My team › Roster: the same strength data as one key number per position. */
export function StrengthStrip() {
  const state = useLeagueApi("/api/leagues/{league}/strength");
  return (
    <Section
      title={useStrengthTitle()}
      caption="Your starters at each position against a stand-in free agent."
      howCalculated={STRENGTH_METHOD}
    >
      <ApiBoundary state={state}>{(rows) => <StatStrip items={strengthStats(rows)} />}</ApiBoundary>
    </Section>
  );
}

export function StrengthSection() {
  const state = useLeagueApi("/api/leagues/{league}/strength");
  return (
    <Section
      title={useStrengthTitle()}
      caption="A low rank is a deep position, where a trade can come from. A high rank is thin: that is the need."
      howCalculated={STRENGTH_METHOD}
    >
      <ApiBoundary state={state}>
        {(rows) => {
          const sorted = sortByPosition(rows);
          const max = Math.max(0, ...sorted.map((r) => r.vor_per_week));
          return (
            <table className="w-full max-w-xl tabular-nums">
              <caption className="sr-only">Strength by position</caption>
              <thead>
                <tr className="text-left text-caption text-muted">
                  <th scope="col" className="py-1 font-normal">
                    Position
                  </th>
                  <th scope="col" className="py-1 font-normal">
                    Points a week over a free agent
                  </th>
                  <th scope="col" className="py-1 text-right font-normal">
                    League rank
                  </th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.position} className="border-t border-line">
                    <th scope="row" className="py-1 text-left font-normal">
                      {r.position}
                    </th>
                    <td className="py-1">
                      <span className="flex items-center gap-2">
                        <span className="w-10 text-right">{r.vor_per_week.toFixed(1)}</span>
                        <span className="w-16 sm:w-32">
                          <HBar fraction={barFraction(r.vor_per_week, max)} label={`${r.vor_per_week.toFixed(1)} points a week`} />
                        </span>
                      </span>
                    </td>
                    <td className="py-1 text-right whitespace-nowrap">{rankText(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        }}
      </ApiBoundary>
    </Section>
  );
}
