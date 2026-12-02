import { useCallback } from "react";
import { useLocation } from "react-router";
import { PageHeader } from "@/components/PageHeader";
import { posOf, stashFilterOf } from "@/features/moves/waivers/logic";
import { type WaiverParams, WaiversContent } from "@/features/moves/waivers/WaiversView";
import { useSearchParam } from "@/lib/useSearchParam";

/** The adds ranking (`?rank=playoffs`, else rest of season), position (`?pos=`) and stash filter (`?stash=fa|mine`). */
function useWaiverParams(): WaiverParams {
  const [rawRank, setRank] = useSearchParam("rank");
  const [rawPos, setPos] = useSearchParam("pos");
  const [rawStash, setStash] = useSearchParam("stash");
  const here = useLocation();
  const onRank = useCallback<WaiverParams["onRank"]>((next) => setRank(next === "ros" ? null : next), [setRank]);
  const onShowAll = useCallback(() => setPos(null), [setPos]);
  const onStashFilter = useCallback<WaiverParams["onStashFilter"]>((next) => setStash(next === "all" ? null : next), [setStash]);
  return {
    rank: rawRank === "playoffs" ? "playoffs" : "ros",
    onRank,
    pos: posOf(rawPos),
    onShowAll,
    stashFilter: stashFilterOf(rawStash),
    onStashFilter,
    here,
  };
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
