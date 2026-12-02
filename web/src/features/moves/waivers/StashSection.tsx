import type { ApiState } from "@/api/envelope";
import { ApiBoundary } from "@/components/ApiBoundary";
import { Callout } from "@/components/Callout";
import { PlayerLink } from "@/components/PlayerLink";
import { RadioGroup } from "@/components/RadioGroup";
import { type Column, ResponsiveTable } from "@/components/ResponsiveTable";
import { Section } from "@/components/Section";
import { formatNumber } from "@/viz";
import { filterStash, STASH_ANCHOR, STASH_CAPTION, type StashData, type StashFilter, type StashRow, stashOptions } from "./logic";
import { linkButtonClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

const COLUMNS: Column<StashRow>[] = [
  {
    label: "Player",
    role: "primary",
    render: (r) => <PlayerLink gsisId={r.gsis_id} name={r.full_name} position={r.position} showPosition />,
  },
  { label: "Status", render: (r) => r.status },
  { label: "First projected week", numeric: true, render: (r) => (r.first_week == null ? "–" : String(r.first_week)) },
  { label: "Playoff weeks (pts)", numeric: true, render: (r) => formatNumber(r.playoff_points) },
  { label: "Owner", render: (r) => (r.is_mine ? "Yours" : "Free agent") },
  { label: "IR-eligible", render: (r) => (r.ir_eligible ? "Yes" : "No") },
];

/** An open IR slot and an injured player who may fill it: a note, not an alert. */
export function OpenIrCallout({ data }: { data: StashData }) {
  if (data.open_ir_slots <= 0 || !data.rows.some((r) => r.ir_eligible)) return null;
  const slots = data.open_ir_slots;
  return (
    <aside aria-label="Open IR slot" className="mb-4">
      <Callout variant="info">
        You have {slots} open IR {slots === 1 ? "slot" : "slots"}.{" "}
        <a href={`#${STASH_ANCHOR}`} className={cn(linkButtonClass, "underline-offset-2 lg:min-h-0")}>
          See injured players to stash
        </a>
        .
      </Callout>
    </aside>
  );
}

type StashProps = {
  state: ApiState<StashData>;
  /** Which rows show (`?stash=`, read by the page). */
  filter: StashFilter;
  onFilter: (next: StashFilter) => void;
};

const EMPTY: Record<StashFilter, string> = {
  all: "No injured players worth stashing",
  fa: "No injured free agent worth stashing",
  mine: "None of your injured players is worth stashing",
};

export function StashSection({ state, filter, onFilter }: StashProps) {
  return (
    <div id={STASH_ANCHOR} className="page-part">
      <Section title="Stash for playoffs" caption={STASH_CAPTION}>
        <ApiBoundary state={state}>
          {(data) => {
            const rows = filterStash(data.rows, filter);
            return (
              <>
                {data.rows.length > 0 && (
                  <RadioGroup
                    look="capsule"
                    label="Show"
                    options={stashOptions(data.rows)}
                    value={filter}
                    onChange={onFilter}
                    className="mb-3"
                  />
                )}
                {rows.length === 0 ? (
                  <p className="py-6 text-muted">{EMPTY[filter]}</p>
                ) : (
                  <ResponsiveTable
                    caption="Injured players to stash"
                    columns={COLUMNS}
                    rows={rows}
                    rowKey={(r) => r.gsis_id}
                    isStrong={(r) => r.is_mine}
                  />
                )}
              </>
            );
          }}
        </ApiBoundary>
      </Section>
    </div>
  );
}
