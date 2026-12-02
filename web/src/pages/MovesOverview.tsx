import { Link } from "react-router";
import { Callout } from "@/components/Callout";
import { useNavTo } from "@/components/layout/navLinks";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { linkButtonClass } from "@/components/ui/styles";
import { OUT_MESSAGE, SEASON_OVER, isDone } from "@/features/effects/phase";
import { MoveList } from "@/features/moves/MoveList";
import { filterMoves } from "@/features/moves/moves";
import { type BestMove, useBestMove } from "@/features/moves/useBestMove";
import type { PagePath } from "@/nav";

const BEST_COUNT = 5;
const EMPTY = "No free agent or trade idea raises your odds right now.";

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "All 7 adds in Waivers" and "All 5 trade ideas in Trades", each counted once its part has loaded. */
function MoreLinks({ best }: { best: BestMove }) {
  const to = useNavTo();
  const links: { path: PagePath; text: string }[] = [
    {
      path: "/moves/waivers",
      text: best.addsPending ? "All adds in Waivers" : `All ${count(filterMoves(best.moves, "fa").length, "add", "adds")} in Waivers`,
    },
    {
      path: "/moves/trades",
      text: best.tradesPending
        ? "All trade ideas in Trades"
        : `All ${count(filterMoves(best.moves, "trades").length, "trade idea", "trade ideas")} in Trades`,
    },
  ];
  return (
    <div className="mt-3.5 flex flex-col border-t border-panel-line pt-1 md:flex-row md:gap-6">
      {links.map((l) => (
        <Link key={l.path} to={to(l.path)} className={linkButtonClass}>
          {l.text}
        </Link>
      ))}
    </div>
  );
}

function BestMoves({ best }: { best: BestMove }) {
  if (isDone(best.phase)) {
    return (
      <p className="text-body">{best.phase === "out" ? `${OUT_MESSAGE}: no add or trade changes your title odds.` : `${SEASON_OVER}.`}</p>
    );
  }
  const pending = best.addsPending || best.tradesPending;
  return (
    <>
      {pending && best.moves.length === 0 ? (
        <p role="status" className="text-muted">
          Simulating your moves…
        </p>
      ) : (
        <MoveList moves={best.moves.slice(0, BEST_COUNT)} empty={EMPTY} />
      )}
      {best.addsError !== null && (
        <p role="alert" className="mt-3 text-caption text-warning">
          The free agent list did not load: {best.addsError}
        </p>
      )}
      {best.tradesFailed && (
        <p role="alert" className="mt-3 text-caption text-warning">
          Trade ideas did not load.
        </p>
      )}
      <MoreLinks best={best} />
    </>
  );
}

/** Adds & trades › Overview: the best move as the answer, then the best five adds and trade ideas in one ranked list. */
export default function MovesOverview() {
  const best = useBestMove();
  const odds = best.phase === "playoffs" ? "title" : "playoff";
  return (
    <div>
      <PageHeader title={best.title} answer={best.answer} />
      {best.closingWeek !== null && (
        <Callout variant="warn" className="mb-6">
          Trades close after week {best.closingWeek}.
        </Callout>
      )}
      <div>
        <Section
          variant="key"
          title={`Best ${BEST_COUNT} moves`}
          caption={`Ranked by ${odds}-odds change, then fantasy points; the two are not converted. Points are net of the drop.`}
        >
          <BestMoves best={best} />
        </Section>
      </div>
    </div>
  );
}
