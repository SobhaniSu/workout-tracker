"use client";

// Shared tooltip: values lead (strong ink), series names follow (muted),
// identity carried by a short line-key in the series color — never colored text.
type TooltipRow = {
  key: string;
  label: string;
  value: string;
  color: string;
};

export function ChartTooltipCard({
  title,
  rows,
}: {
  title: string;
  rows: TooltipRow[];
}) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2 shadow-2xl">
      <p className="mb-1 text-xs text-fg-subtle">{title}</p>
      {rows.map((row) => (
        <p key={row.key} className="flex items-center gap-2 text-sm">
          <span
            className="inline-block h-0.5 w-3 rounded-full"
            style={{ background: row.color }}
            aria-hidden="true"
          />
          <span className="font-semibold tabular-nums">{row.value}</span>
          <span className="text-xs text-fg-muted">{row.label}</span>
        </p>
      ))}
    </div>
  );
}
