import { RadioGroup } from "@/components/RadioGroup";
import { Section } from "@/components/Section";
import { Comparison } from "./Comparison";
import { RECOMMENDED_OBJECTIVE } from "./calls";
import { NO_SWAP_TEXT, OBJECTIVES, type ObjectiveKey, type WinProbability, labelOf, lineupsDiffer } from "./logic";

type Props = {
  odds: WinProbability;
  objective: ObjectiveKey;
  /** The objective picked by hand, or null while the recommended one shows. */
  chosen: ObjectiveKey | null;
  onPick: (key: ObjectiveKey) => void;
};

/** The objective switch and how each objective's lineup compares, open on the page while games are left. */
export function OtherWays({ odds, objective, chosen, onPick }: Props) {
  return (
    <Section
      title="Other ways to pick"
      caption="Optimize for expected points, win chance, ceiling or floor, and compare what each would start."
    >
      {odds.script && (
        <p className="text-body">
          {odds.script}. We start from {labelOf(RECOMMENDED_OBJECTIVE)}
          {chosen ? ` (showing ${labelOf(chosen)})` : ""}.
        </p>
      )}
      {lineupsDiffer(odds.comparison) && (
        <RadioGroup
          label="Optimize for"
          options={OBJECTIVES}
          value={objective}
          onChange={onPick}
          className="mt-3 flex flex-wrap gap-2"
          optionClassName={(on) =>
            `rounded-full border px-3 text-body ${on ? "border-forest bg-forest font-medium text-white" : "border-panel-line bg-surface text-forest hover:border-forest"}`
          }
        />
      )}
      {odds.swap?.differs && odds.swap.text && (
        <p role="note" className="mt-4 rounded-xl border border-line p-4 text-body text-label">
          {odds.swap.text}
        </p>
      )}
      {odds.swap && !odds.swap.differs && <p className="mt-4 text-caption text-muted">{NO_SWAP_TEXT}</p>}
      <div className="mt-4">
        <Comparison rows={odds.comparison} />
      </div>
    </Section>
  );
}
