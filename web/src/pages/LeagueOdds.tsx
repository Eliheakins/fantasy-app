import { PageHeader } from "@/components/PageHeader";
import { doneMessage, phaseOf, usePhaseRow } from "@/features/effects/phase";
import { OddsByWeek } from "@/features/season/OddsByWeek";
import { MyBracket, SeasonOddsSection, SeedSection } from "@/features/season/outlook/OutlookSections";

/** League › Odds: my odds week by week (the key panel), every team's odds, where I finish, then the bracket once set.
 * Once my playoffs start the seeds are settled: the bracket, then every team's title chance (a line first once out). */
export default function LeagueOdds() {
  const row = usePhaseRow();
  const phase = phaseOf(row);
  const done = doneMessage(phase, row?.playoff_label);
  return (
    <div>
      <PageHeader visuallyHidden title="Odds" />
      {phase === "season" ? (
        <>
          <OddsByWeek />
          <SeasonOddsSection />
          <SeedSection />
          <MyBracket />
        </>
      ) : (
        <>
          {done && <p className="page-part text-body">{done}</p>}
          <MyBracket />
          <SeasonOddsSection playoffs />
        </>
      )}
    </div>
  );
}
