import { ApiBoundary, NoData } from "@/components/ApiBoundary";
import { PageHeader } from "@/components/PageHeader";
import { useWho } from "@/lib/who";
import { useLeague, useLeagueApi } from "@/lib/league";
import { NO_ODDS_ROW, mine, oddsPercent } from "@/lib/odds";
import { useHeld } from "@/lib/useHeld";
import { Explain, ExplainDelta, NOISE_PERCENT } from "@/viz";

const TITLE_WAITING = "League";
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
  const row = odds.kind === "ready" ? mine(odds.data) : null;
  const changeRow = digest.kind === "ready" ? mine(digest.data.odds_change) : null;
  const change = changeRow?.d_playoffs;
  const header = row ? (
    <PageHeader
      title={
        <>
          {who.name ? `${who.name}: ` : ""}
          <Explain why={SIM_WHY} inHeading>
            {oddsPercent(row.p_playoffs)}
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
          A bye is <Explain why={SIM_WHY}>{oddsPercent(row.p_bye)}</Explain> and the title{" "}
          <Explain why={SIM_WHY}>{oddsPercent(row.p_title)}</Explain>.
        </>
      }
    />
  ) : null;
  // a refetch must not unmount the numbers the reader has open
  const held = useHeld(header, !row, String(league));
  if (held) return held;
  return (
    <>
      <PageHeader title={TITLE_WAITING} />
      {odds.kind !== "loading" && (
        <ApiBoundary state={odds}>{(rows) => <NoData message={rows.length > 0 ? NO_ODDS_ROW : undefined} />}</ApiBoundary>
      )}
    </>
  );
}
