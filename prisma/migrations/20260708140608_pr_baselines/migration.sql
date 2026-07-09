-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PersonalRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" REAL NOT NULL,
    "reps" INTEGER,
    "date" DATETIME NOT NULL,
    "isBaseline" BOOLEAN NOT NULL DEFAULT false,
    "workoutId" TEXT,
    "setId" TEXT,
    CONSTRAINT "PersonalRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PersonalRecord_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PersonalRecord_workoutId_fkey" FOREIGN KEY ("workoutId") REFERENCES "Workout" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PersonalRecord_setId_fkey" FOREIGN KEY ("setId") REFERENCES "WorkoutSet" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PersonalRecord" ("date", "exerciseId", "id", "reps", "setId", "type", "userId", "value", "workoutId") SELECT "date", "exerciseId", "id", "reps", "setId", "type", "userId", "value", "workoutId" FROM "PersonalRecord";
DROP TABLE "PersonalRecord";
ALTER TABLE "new_PersonalRecord" RENAME TO "PersonalRecord";
CREATE INDEX "PersonalRecord_exerciseId_type_date_idx" ON "PersonalRecord"("exerciseId", "type", "date");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
