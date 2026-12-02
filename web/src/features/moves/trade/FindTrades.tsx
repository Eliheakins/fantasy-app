import { type Column, ResponsiveTable } from "@/components/ResponsiveTable";
import { Delta, NOISE_PERCENT, toPoints } from "@/viz";
import { marketDate, marketText } from "./logic";
import type { FoundTrade } from "./types";

/** "You fill: WR" / "They fill: RB, WR" on two lines; a side with no named need says "none". */
function FillsNote({ r }: { r: Pick<FoundTrade, "my_fills" | "their_fills"> }) {
  return (
    <>
      <span className="block whitespace-nowrap">{`You fill: ${r.my_fills || "none"}`}</span>
      <span className="block whitespace-nowrap">{`They fill: ${r.their_fills || "none"}`}</span>
    </>
  );
}

/** The partner and the kind of trade; "need swap" says what that means because it is not a win for both. */
function PartnerKind({ r }: { r: FoundTrade }) {
  const kind = r.kind.replace("-", "‑"); // no line break inside "win-win"
  return (
    <>
      {r.partner}
      <span className="block whitespace-nowrap text-caption font-normal text-muted">{kind}</span>
    </>
  );
}

/** A change in odds (a fraction) in percentage points; a missing one reads as a dash. */
export const oddsChange = (fraction: number | null) => (
  <Delta points={fraction === null ? Number.NaN : toPoints(fraction)} noise={NOISE_PERCENT} />
);

const COLUMNS: readonly Column<FoundTrade>[] = [
  { label: "Partner", role: "primary", render: (r) => <PartnerKind r={r} /> },
  { label: "You give", render: (r) => r.give },
  { label: "You get", render: (r) => r.get },
  { label: "Your playoff odds (pp)", numeric: true, render: (r) => oddsChange(r.my_playoff) },
  { label: "Your title odds (pp)", numeric: true, render: (r) => oddsChange(r.my_title) },
  { label: "Their playoff odds (pp)", numeric: true, render: (r) => oddsChange(r.their_playoff) },
  { label: "Their title odds (pp)", numeric: true, render: (r) => oddsChange(r.their_title) },
  { label: "Needs filled", render: (r) => <FillsNote r={r} /> },
  {
    label: "Market value",
    render: (r) =>
      r.market ? (
        <span className="text-muted">
          {`${marketText(r.market)} `}
          <span className="whitespace-nowrap">{`(${marketDate(r.market)})`}</span>
        </span>
      ) : (
        ""
      ),
  },
  { label: "Title error (± pp)", numeric: true, render: (r) => toPoints(r.se_title).toFixed(2) },
];

/** The trades a search found, both sides' odds and needs. */
export function FoundTradesTable({ rows }: { rows: readonly FoundTrade[] }) {
  if (rows.length === 0) {
    return (
      <p className="measure py-2 text-muted">No trade fills a need for both teams right now. Try again after rosters or waivers change.</p>
    );
  }
  return (
    <ResponsiveTable
      caption="Trades that fill a position of need for both teams, with the change in odds in percentage points"
      columns={COLUMNS}
      breakpoint="xl"
      rows={rows}
      rowKey={(r) => `${r.partner}|${r.give}|${r.get}`}
    />
  );
}
