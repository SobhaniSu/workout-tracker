-- AlterTable
ALTER TABLE "Workout" ADD COLUMN "completedAt" DATETIME;

-- AlterTable
ALTER TABLE "WorkoutSet" ADD COLUMN "completedAt" DATETIME;

-- CreateIndex
CREATE INDEX "Workout_userId_completedAt_idx" ON "Workout"("userId", "completedAt");
