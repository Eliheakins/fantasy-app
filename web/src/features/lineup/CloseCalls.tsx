import { Section } from "@/components/Section";
import { Confidence, Explain, formatPercent } from "@/viz";
import { slotShareWhy } from "./explain";
import { type SlotCall, REASON_OF, callText, scratchFallbacks, splitCalls, winnerShare } from "./calls";
import { type LineupRow, type ObjectiveKey, slotLabel } from "./logic";
import { rowRuleClass } from "@/components/ui/styles";
import { count } from "@/lib/text";
import { cn } from "@/lib/utils";

const LIST_ITEM = cn(rowRuleClass, "flex min-h-[44px] flex-wrap items-center gap-x-3 py-2");

/** The slots that are genuinely close, then the clear ones in one muted list, then what to do if a starter is scratched. */
export function CloseCalls({
  calls,
  rows,
  objective,
}: {
  calls: readonly SlotCall[];
  rows: readonly LineupRow[];
  objective: ObjectiveKey;
}) {
  const names = Object.fromEntries(rows.map((r) => [r.gsis_id, r.full_name]));
  const locked = new Set(rows.filter((r) => r.locked).map((r) => r.gsis_id));
  const { close, clear } = splitCalls(calls, locked);
  const reason = REASON_OF[objective];
  const fallbacks = scratchFallbacks(rows);
  const open = close.length + clear.length;
  if (open === 0 && fallbacks.length === 0) return null;
  return (
    <Section title="Close calls">
      {open > 0 && close.length === 0 && <p className="text-body">No slot is close.</p>}
      {close.length > 0 && (
        <ul>
          {close.map((c) => (
            <li key={`${c.slot}|${c.starter}`} className={LIST_ITEM}>
              <span>{callText(c, names, reason)}</span>
              {c.share !== null && (
                <Explain
                  why={slotShareWhy(c.share)}
                  about={`${slotLabel(c.slot)}, starter ahead in ${formatPercent(c.share)} of paired draws`}
                >
                  <Confidence share={winnerShare(c)} />
                </Explain>
              )}
            </li>
          ))}
        </ul>
      )}
      {clear.length > 0 && (
        <div className="mt-2 text-caption text-muted">
          <p>{count(clear.length, "slot is", "slots are")} clear</p>
          <ul>
            {clear.map((c) => (
              <li key={`${c.slot}|${c.starter}`}>{callText(c, names)}</li>
            ))}
          </ul>
        </div>
      )}
      {fallbacks.length > 0 && (
        <>
          <h3 className="mt-3 text-body font-semibold">If a starter is scratched</h3>
          <ul>
            {fallbacks.map((f) => (
              <li key={f.gsisId} className={LIST_ITEM}>
                {f.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}
