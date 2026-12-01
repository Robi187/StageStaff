-- Additive only: speeds up month/dashboard queries and response lookups.
-- No tables or rows are changed.

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ShiftOccurrence_date_idx" ON "ShiftOccurrence"("date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Response_occurrenceId_idx" ON "Response"("occurrenceId");
