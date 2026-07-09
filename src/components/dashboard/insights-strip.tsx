import {
  CalendarCheck,
  ChevronRight,
  CircleAlert,
  Scale,
  Target,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { DashboardInsightDTO } from "@/types/analytics";

const ICONS: Record<DashboardInsightDTO["type"], LucideIcon> = {
  pr: Trophy,
  recommendation: Target,
  improvement: TrendingUp,
  neglect: CircleAlert,
  balance: Scale,
  consistency: CalendarCheck,
};

function InsightCard({ insight }: { insight: DashboardInsightDTO }) {
  const Icon = ICONS[insight.type];
  const body = (
    <>
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg",
          insight.tone === "positive" && "bg-success-soft text-success",
          insight.tone === "warning" && "bg-warning/10 text-warning",
          insight.tone === "neutral" && "bg-surface-2 text-fg-muted",
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-snug font-medium">
          {insight.message}
        </span>
        {insight.detail && (
          <span className="mt-0.5 block text-xs text-fg-subtle">
            {insight.detail}
          </span>
        )}
      </span>
      {insight.href && (
        <ChevronRight className="size-4 shrink-0 self-center text-fg-subtle" />
      )}
    </>
  );

  const className =
    "flex items-start gap-3 rounded-card border border-border bg-surface px-4 py-3.5";
  return insight.href ? (
    <Link
      href={insight.href}
      className={cn(className, "transition-colors hover:border-border-strong")}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

export function InsightsStrip({
  insights,
  title = "Insights",
}: {
  insights: DashboardInsightDTO[];
  title?: string | null;
}) {
  if (insights.length === 0) return null;
  return (
    <section className="mb-8">
      {title && (
        <h2 className="mb-3 text-xs font-medium tracking-wide text-fg-subtle uppercase">
          {title}
        </h2>
      )}
      <div className="grid gap-2 lg:grid-cols-3">
        {insights.map((insight) => (
          <InsightCard key={insight.type} insight={insight} />
        ))}
      </div>
    </section>
  );
}
