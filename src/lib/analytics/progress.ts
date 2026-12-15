// Deterministic progress detection. The mechanism is one explainable idea
// applied consistently: compare the best result of the last 28 days against
// the 28 days before that. Windowed comparison is robust to single-session
// noise and every insight can state exactly why it fired.
import { formatDayMonth } from "@/lib/dates";
import { calendarDaysBetween } from "@/lib/timezone";
import type { MeasuredSession } from "./types";

export type InsightTone = "positive" | "neutral" | "warning";

export type ExerciseInsight = {
  type:
    | "improving"
    | "declining"
    | "plateau"
    | "inactive"
    | "volume-spike"
    | "volume-drop";
  tone: InsightTone;
  message: string;
  detail?: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const INACTIVE_AFTER_DAYS = 14;
export const TREND_WINDOW_DAYS = 28;
export const TREND_THRESHOLD = 0.03; // ±3% counts as real movement
export const PLATEAU_MIN_SESSIONS = 4;
export const VOLUME_SWING_THRESHOLD = 0.4; // ±40% vs trailing average

/** Best strength signal in a window: e1RM for weighted work, top reps otherwise. */
function windowBest(sessions: MeasuredSession[]): number | null {
  let best: number | null = null;
  for (const session of sessions) {
    const value = session.metrics.bestE1rm ?? session.metrics.topReps;
    if (value > 0 && (best === null || value > best)) best = value;
  }
  return best;
}

export type WindowedTrend = {
  /** Fractional change, e.g. 0.052 = +5.2%. */
  change: number;
  recentBest: number;
  previousBest: number;
  sessionCount: number;
};

/** Last 28 days vs the 28 before — the shared trend mechanism. */
export function windowedTrend(
  sessions: MeasuredSession[],
  now: Date,
): WindowedTrend | null {
  const windowMs = TREND_WINDOW_DAYS * DAY_MS;
  const recent = sessions.filter(
    (s) => now.getTime() - s.date.getTime() < windowMs,
  );
  const previous = sessions.filter((s) => {
    const age = now.getTime() - s.date.getTime();
    return age >= windowMs && age < 2 * windowMs;
  });
  const recentBest = windowBest(recent);
  const previousBest = windowBest(previous);
  if (recentBest === null || previousBest === null || previousBest <= 0) {
    return null;
  }
  return {
    change: (recentBest - previousBest) / previousBest,
    recentBest,
    previousBest,
    sessionCount: recent.length + previous.length,
  };
}

export function detectExerciseProgress(
  sessions: MeasuredSession[],
  now: Date,
  timeZone: string,
): ExerciseInsight[] {
  const insights: ExerciseInsight[] = [];
  if (sessions.length === 0) return insights;

  const last = sessions[sessions.length - 1];
  // Calendar days in the user's zone: last Monday → this Monday is 7.
  const daysSinceLast = calendarDaysBetween(last.date, now, timeZone);
  if (daysSinceLast >= INACTIVE_AFTER_DAYS) {
    insights.push({
      type: "inactive",
      tone: "warning",
      message: `Not trained in ${daysSinceLast} days`,
      detail: `Last session ${formatDayMonth(last.date, timeZone)}`,
    });
  }

  const trend = windowedTrend(sessions, now);
  if (trend) {
    const pct = Math.abs(Math.round(trend.change * 1000) / 10);
    const usesWeight = sessions.some((s) => s.metrics.bestE1rm !== null);
    const unit = usesWeight ? "estimated 1RM" : "top reps";
    if (trend.change >= TREND_THRESHOLD) {
      insights.push({
        type: "improving",
        tone: "positive",
        message: `Up ${pct}% over the last 4 weeks`,
        detail: `Best ${unit}: ${trend.previousBest} → ${trend.recentBest}`,
      });
    } else if (trend.change <= -TREND_THRESHOLD) {
      insights.push({
        type: "declining",
        tone: "warning",
        message: `Down ${pct}% vs the previous 4 weeks`,
        detail: `Best ${unit}: ${trend.previousBest} → ${trend.recentBest}`,
      });
    } else if (trend.sessionCount >= PLATEAU_MIN_SESSIONS) {
      insights.push({
        type: "plateau",
        tone: "neutral",
        message: "Holding steady for 8 weeks",
        detail: `Best ${unit} unchanged within ±3% — consider a change of stimulus`,
      });
    }
  }

  if (sessions.length >= 4) {
    const prior = sessions.slice(-4, -1);
    const trailingAvg =
      prior.reduce((sum, s) => sum + s.metrics.volumeKg, 0) / prior.length;
    if (trailingAvg > 0) {
      const swing = (last.metrics.volumeKg - trailingAvg) / trailingAvg;
      const pct = Math.abs(Math.round(swing * 100));
      if (swing >= VOLUME_SWING_THRESHOLD) {
        insights.push({
          type: "volume-spike",
          tone: "neutral",
          message: `Last session volume ${pct}% above your recent average`,
          detail: "Big jumps are fine occasionally — watch recovery",
        });
      } else if (swing <= -VOLUME_SWING_THRESHOLD) {
        insights.push({
          type: "volume-drop",
          tone: "neutral",
          message: `Last session volume ${pct}% below your recent average`,
        });
      }
    }
  }

  return insights;
}
