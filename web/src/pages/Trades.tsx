import { PageHeader } from "@/components/PageHeader";
import { StrengthSection } from "@/features/moves/trade/StrengthSection";
import { TradeBuilder } from "@/features/moves/trade/TradeBuilder";
import { TradeIdeas } from "@/features/moves/trade/TradeIdeas";

/** Adds & trades › Trades: the live trade builder (the key panel), the trade ideas with a new search, then where the
 * roster is strong or thin. */
export default function Trades() {
  return (
    <div>
      <PageHeader visuallyHidden title="Trades" />
      <div>
        <TradeBuilder />
        <TradeIdeas />
        <StrengthSection />
      </div>
    </div>
  );
}
