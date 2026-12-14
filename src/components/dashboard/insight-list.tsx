import {
  CalendarCheck,
  CircleAlert,
  Scale,
  Target,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { ListGroup, ListRow, type ListIconTone } from "@/components/ui/list";
import type { DashboardInsightDTO } from "@/types/analytics";

const ICONS: Record<DashboardInsightDTO["type"], LucideIcon> = {
  pr: Trophy,
  recommendation: Target,
  improvement: TrendingUp,
  neglect: CircleAlert,
  balance: Scale,
  consistency: CalendarCheck,
};

/** Records read as gold, next-session targets as the accent; the rest by tone. */
function toneOf(insight: DashboardInsightDTO): ListIconTone {
  if (insight.type === "pr") return "warning";
  if (insight.type === "recommendation") return "accent";
  return insight.tone === "positive" ? "positive" : insight.tone;
}

export function InsightList({ insights }: { insights: DashboardInsightDTO[] }) {
  return (
    <ListGroup>
      {insights.map((insight) => (
        <ListRow
          key={`${insight.type}-${insight.message}`}
          href={insight.href}
          icon={ICONS[insight.type]}
          tone={toneOf(insight)}
          title={insight.message}
          subtitle={insight.detail}
        />
      ))}
    </ListGroup>
  );
}
