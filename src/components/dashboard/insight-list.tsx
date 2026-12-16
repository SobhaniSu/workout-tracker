import {
  CalendarCheck,
  CircleAlert,
  Scale,
  Target,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { RecordRise } from "@/components/brand/mark";
import { ListGroup, ListRow, type ListIconTone } from "@/components/ui/list";
import type { DashboardInsightDTO } from "@/types/analytics";

const ICONS: Record<DashboardInsightDTO["type"], LucideIcon> = {
  pr: RecordRise,
  recommendation: Target,
  improvement: TrendingUp,
  neglect: CircleAlert,
  balance: Scale,
  consistency: CalendarCheck,
};

/** A new best is a record moment, so it gets the porphyry tile; warnings
 *  keep their tone. Direction (up/down) and targets stay neutral — bronze is
 *  reserved for the action. */
function toneOf(insight: DashboardInsightDTO): ListIconTone {
  if (insight.type === "pr") return "record";
  if (insight.type === "consistency") return "neutral";
  return insight.tone === "warning" ? "warning" : "neutral";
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
