import { ApiBoundary, NoData } from "@/components/ApiBoundary";
import { PageHeader } from "@/components/PageHeader";
import { useWho } from "@/lib/who";
import { useLeague, useLeagueApi } from "@/lib/league";
import { useHeld } from "@/lib/useHeld";
import { Explain, ExplainDelta, NOISE_PERCENT, formatPercent } from "@/viz";

const TITLE_WAITING = "League";
const NO_ROW_FOR_ME = "The saved odds have no row for your team.";
const SIM_WHY =
  "Share of the stored simulated seasons in which your team earns this, from the latest saved run. Playoff odds, bye and title come from the same seasons.";
const changeWhy = (week: number | undefined, prev: number | null | undefined) =>
  `Your playoff chance in the latest saved run${week === undefined ? "" : ` (as of week ${week})`} minus the previous saved run${prev == null ? "" : ` (as of week ${prev})`}. Percentage points.`;

/** h1 = the playoff odds; the sentence adds the week's change, the bye and the title chance. */
export function SeasonHeader() {
  const who = useWho();
  const odds = useLeagueApi("/api/leagues/{league}/season-odds");
  const digest = useLeagueApi("/api/leagues/{league}/digest");
  const { league } = useLeague();
  const mine = odds.kind === "ready" ? odds.data.find((r) => r.is_me) : undefined;
  const changeRow = digest.kind === "ready" ? digest.data.odds_change.find((r) => r.is_me) : undefined;
  const change = changeRow?.d_playoffs;
  const header = mine ? (
    <PageHeader
      title={
        <>
          {who.name ? `${who.name}: ` : ""}
          <Explain why={SIM_WHY} inHeading>
            {formatPercent(mine.p_playoffs)}
          </Explain>{" "}
          to make the playoffs
        </>
      }
      answer={
        <>
          {change != null && (
            <>
              <ExplainDelta
                points={change * 100}
                noise={NOISE_PERCENT}
                why={changeWhy(changeRow?.as_of_week, changeRow?.prev_as_of_week)}
              />{" "}
              <span className="text-muted">pp since the last week's run.</span>{" "}
            </>
          )}
          A bye is <Explain why={SIM_WHY}>{formatPercent(mine.p_bye)}</Explain> and the title{" "}
          <Explain why={SIM_WHY}>{formatPercent(mine.p_title)}</Explain>.
        </>
      }
    />
  ) : null;
  // a refetch must not unmount the numbers the reader has open
  const held = useHeld(header, !mine, String(league));
  if (held) return held;
  return (
    <>
      <PageHeader title={TITLE_WAITING} />
      {odds.kind !== "loading" && (
        <ApiBoundary state={odds}>{(rows) => <NoData message={rows.length > 0 ? NO_ROW_FOR_ME : undefined} />}</ApiBoundary>
      )}
    </>
  );
}
