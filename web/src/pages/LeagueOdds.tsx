import { PageHeader } from "@/components/PageHeader";
import { OddsByWeek } from "@/features/season/OddsByWeek";
import { MyBracket, SeasonOddsSection, SeedSection } from "@/features/season/outlook/OutlookSections";

/** League › Odds: my odds week by week (the key panel), every team's odds, where I finish, then the bracket once set. */
export default function LeagueOdds() {
  return (
    <div>
      <PageHeader visuallyHidden title="Odds" />
      <div>
        <OddsByWeek />
        <SeasonOddsSection />
        <SeedSection />
        <MyBracket />
      </div>
    </div>
  );
}
