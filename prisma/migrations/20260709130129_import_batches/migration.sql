-- AlterTable
ALTER TABLE "Workout" ADD COLUMN "importBatchId" TEXT;

-- CreateIndex
CREATE INDEX "Workout_userId_importBatchId_idx" ON "Workout"("userId", "importBatchId");
