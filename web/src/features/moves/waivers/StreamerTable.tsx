import { ApiBoundary, NoData } from "@/components/ApiBoundary";
import type { ApiState } from "@/api/envelope";
import { type Column, ResponsiveTable } from "@/components/ResponsiveTable";
import { Section } from "@/components/Section";
import { formatNumber } from "@/viz";
import { STREAM_CAPTION, STREAM_METHOD, type StreamerRow } from "./logic";

function columns(single: string, mineMarker: string): Column<StreamerRow>[] {
  return [
    { label: single, role: "primary", render: (r) => `${r.name ?? "–"}${r.is_mine ? ` ${mineMarker}` : ""}` },
    { label: "Team", render: (r) => r.team ?? "–" },
    { label: "This week (pts)", numeric: true, render: (r) => formatNumber(r.this_week) },
    { label: "Next 3 weeks (pts)", numeric: true, render: (r) => formatNumber(r.next_three) },
  ];
}

type Props = {
  /** Plural heading ("Defenses"); the first column is its singular. */
  label: string;
  state: ApiState<StreamerRow[]>;
  /** Text after my unit's name, so it is not marked by colour alone. */
  mineMarker: string;
};

/** One streaming table as a section: the best units for the next three weeks, mine highlighted. */
export function StreamerTable({ label, state, mineMarker }: Props) {
  return (
    <Section title={label} caption={`${STREAM_CAPTION} Yours is highlighted.`} howCalculated={STREAM_METHOD}>
      {state.kind === "no_data" ? (
        <NoData message="Run the streaming stage to see this." />
      ) : (
        <ApiBoundary state={state}>
          {(rows) => (
            <ResponsiveTable
              caption={`${label} to stream`}
              columns={columns(label.slice(0, -1), mineMarker)}
              rows={rows}
              rowKey={(r) => `${r.name}-${r.team}`}
              isStrong={(r) => r.is_mine}
            />
          )}
        </ApiBoundary>
      )}
    </Section>
  );
}
