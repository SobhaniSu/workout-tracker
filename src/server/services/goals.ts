// Goal completion checks. Exercise goals are evaluated against the PR table
// (already recomputed by the time this runs); body-metric goals get checked
// when body metrics land in a later milestone.
import type { GoalType, PersonalRecordType, Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

const GOAL_TO_PR: Partial<Record<GoalType, PersonalRecordType>> = {
  EXERCISE_WEIGHT: "MAX_WEIGHT",
  EXERCISE_E1RM: "MAX_E1RM",
  EXERCISE_REPS: "MAX_REPS",
};

export async function checkExerciseGoals(
  tx: Tx,
  userId: string,
): Promise<{ id: string; title: string }[]> {
  const goals = await tx.goal.findMany({
    where: {
      userId,
      status: "ACTIVE",
      type: { in: ["EXERCISE_WEIGHT", "EXERCISE_E1RM", "EXERCISE_REPS"] },
      targetValue: { not: null },
      exerciseId: { not: null },
    },
  });

  const completed: { id: string; title: string }[] = [];
  for (const goal of goals) {
    const prType = GOAL_TO_PR[goal.type];
    if (!prType || goal.targetValue === null || goal.exerciseId === null) continue;
    const best = await tx.personalRecord.aggregate({
      where: { userId, exerciseId: goal.exerciseId, type: prType },
      _max: { value: true },
    });
    const current = best._max.value;
    if (current === null) continue;
    const met =
      goal.direction === "DECREASE"
        ? current <= goal.targetValue
        : current >= goal.targetValue;
    if (met) {
      await tx.goal.update({
        where: { id: goal.id },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
      completed.push({ id: goal.id, title: goal.title });
    }
  }
  return completed;
}
