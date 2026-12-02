import { useLocation } from "react-router";
import { PageHeader } from "@/components/PageHeader";
import { WeeksAheadSection } from "@/features/lineup/WeeksAheadSection";

/** My team › Weeks ahead: the best lineup for each remaining week. */
export default function WeeksAhead() {
  const here = useLocation();
  return (
    <div>
      <PageHeader title="Weeks ahead" visuallyHidden />
      <WeeksAheadSection here={here} />
    </div>
  );
}
