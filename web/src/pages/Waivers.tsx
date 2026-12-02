import { useCallback } from "react";
import { useLocation } from "react-router";
import { PageHeader } from "@/components/PageHeader";
import { posOf, type Rank, stashFilterOf } from "@/features/moves/waivers/logic";
import { type WaiverParams, WaiversContent } from "@/features/moves/waivers/WaiversView";
import { useEnumParam, useSearchParam } from "@/lib/useSearchParam";

const rankOf = (raw: string | null): Rank => (raw === "playoffs" ? "playoffs" : "ros");

/** The adds ranking (`?rank=playoffs`, else rest of season), position (`?pos=`) and stash filter (`?stash=fa|mine`). */
function useWaiverParams(): WaiverParams {
  const [rank, onRank] = useEnumParam("rank", rankOf, "ros");
  const [rawPos, setPos] = useSearchParam("pos");
  const [stashFilter, onStashFilter] = useEnumParam("stash", stashFilterOf, "all");
  const here = useLocation();
  const onShowAll = useCallback(() => setPos(null), [setPos]);
  return { rank, onRank, pos: posOf(rawPos), onShowAll, stashFilter, onStashFilter, here };
}

/** Adds & trades › Waivers: the adds (the key panel), then the injured players to stash for the playoffs. */
export default function Waivers() {
  return (
    <div>
      <PageHeader visuallyHidden title="Waivers" />
      <WaiversContent {...useWaiverParams()} />
    </div>
  );
}
