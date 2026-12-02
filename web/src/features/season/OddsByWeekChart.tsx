import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { useMinWidth } from "@/hooks/useMediaQuery";
import { oddsPercent } from "@/lib/odds";
import { DataTableFallback, formatPercent } from "@/viz";
import { AXIS, MY_LINE, TICK_COLOR } from "@/viz/chartTheme";
import { type WeekOdds, wrapNote } from "./logic";

const Y_TICKS = [0, 0.25, 0.5, 0.75, 1];
const BAR_MAX_PX = 64;
const BAR_RADIUS: [number, number, number, number] = [4, 4, 0, 0];
const NOTE_CHARS = 20;
const LINE_PX = 13;
const AXIS_PX = 28;
/** Gridlines on the key panel's green: the panel's own rule colour, lighter than the page's. */
const PANEL_GRID = "var(--lf-panel-line)";

type TickProps = { x?: number | string; y?: number | string; payload?: { value?: number | string } };

/** "Week 7" from md up, "W7" on phones, where full labels collide. */
const weekLabel = (week: unknown, wide: boolean) => (wide ? `Week ${String(week)}` : `W${String(week)}`);

/** The week under a column and, from md up, its events in muted lines below (on phones they are a list under the chart). */
function WeekTick({ x = 0, y = 0, payload, notes, wide }: TickProps & { notes: ReadonlyMap<number, string[]>; wide: boolean }) {
  const week = Number(payload?.value);
  const lines = wide ? (notes.get(week) ?? []).flatMap((n) => wrapNote(n, NOTE_CHARS)) : [];
  return (
    <text x={Number(x)} y={Number(y)} textAnchor="middle" fontSize={12}>
      <tspan x={Number(x)} dy={14} fill="var(--lf-ink)">
        {weekLabel(week, wide)}
      </tspan>
      {lines.map((line, i) => (
        <tspan key={`${i}-${line}`} x={Number(x)} dy={LINE_PX} fill={TICK_COLOR} fontSize={11}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/** My playoff odds at the end of each week's run as one series of columns, the value on each, 0 to 100% with light
 * gridlines. Events are written under their week (a list on phones), and the numbers sit in a table for screen readers. */
export function OddsByWeekChart({ weeks }: { weeks: readonly WeekOdds[] }) {
  const wide = useMinWidth("md");
  const notes = new Map(weeks.map((w) => [w.week, w.notes]));
  const noteLines = !wide ? 0 : Math.max(0, ...weeks.map((w) => w.notes.flatMap((n) => wrapNote(n, NOTE_CHARS)).length));
  const noted = weeks.filter((w) => w.notes.length > 0);
  return (
    <div>
      <div className="h-60 w-full md:h-72" role="img" aria-label="Your playoff odds at the end of each week, column chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={[...weeks]} margin={{ top: 24, right: 8, bottom: 0, left: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke={PANEL_GRID} />
            <XAxis
              dataKey="week"
              {...AXIS}
              stroke={PANEL_GRID}
              interval={wide ? 0 : "preserveStartEnd"}
              tickFormatter={(v: unknown) => weekLabel(v, wide)}
              height={AXIS_PX + noteLines * LINE_PX}
              tick={(p: TickProps) => <WeekTick {...p} notes={notes} wide={wide} />}
            />
            <YAxis domain={[0, 1]} ticks={Y_TICKS} tickFormatter={(v: number) => formatPercent(v)} {...AXIS} axisLine={false} width={44} />
            <Bar dataKey="odds" fill={MY_LINE} maxBarSize={BAR_MAX_PX} radius={BAR_RADIUS} isAnimationActive={false}>
              <LabelList
                dataKey="odds"
                position="top"
                formatter={(v: unknown) => oddsPercent(typeof v === "number" ? v : null)}
                fill="var(--lf-ink)"
                fontSize={13}
                fontWeight={600}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {noted.length > 0 && (
        <ul aria-label="Your season events" className="mt-2.5 flex flex-col gap-1 text-caption text-label md:hidden">
          {noted.map((w) => (
            <li key={w.week}>
              <span className="font-semibold">Week {w.week}</span> {w.notes.join("; ")}
            </li>
          ))}
        </ul>
      )}
      <DataTableFallback
        summary="Show odds by week as a table"
        caption="Your playoff odds at the end of each week, with your season events"
        columns={["Week", "Playoff odds", "Events"]}
        rows={weeks.map((w) => [`Week ${w.week}`, oddsPercent(w.odds), w.notes.join("; ") || "–"])}
      />
    </div>
  );
}
