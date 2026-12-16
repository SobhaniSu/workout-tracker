"use client";

// Shared tooltip: values lead (strong ink), series names follow (muted),
// identity carried by a short line-key in the series color — never colored text.
export type TooltipRow = {
  key: string;
  label: string;
  value: string;
  color: string;
  /** Draw the key dashed, matching a dashed series line. */
  dashed?: boolean;
};

/** A short line in the series colour — solid, or dashed like its series. */
export function SeriesKey({ color, dashed, width = 12 }: { color: string; dashed?: boolean; width?: number }) {
  return (
    <svg width={width} height="2" className="shrink-0" aria-hidden="true">
      <line
        x1="0"
        y1="1"
        x2={width}
        y2="1"
        stroke={color}
        strokeWidth="2"
        strokeDasharray={dashed ? "3 2" : undefined}
      />
    </svg>
  );
}

export function ChartTooltipCard({
  title,
  rows,
}: {
  title: string;
  rows: TooltipRow[];
}) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2 shadow-2xl">
      <p className="mb-1 text-xs text-fg-muted">{title}</p>
      {rows.map((row) => (
        <p key={row.key} className="flex items-center gap-2 text-sm">
          <SeriesKey color={row.color} dashed={row.dashed} />
          <span className="font-semibold tabular-nums">{row.value}</span>
          <span className="text-xs text-fg-muted">{row.label}</span>
        </p>
      ))}
    </div>
  );
}
