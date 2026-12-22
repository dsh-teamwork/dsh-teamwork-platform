-- Modify "loop_drafts" table
ALTER TABLE "loop_drafts" ADD COLUMN "subject_location" jsonb NULL;
-- Modify "loops" table
ALTER TABLE "loops" ADD COLUMN "subject_location" jsonb NULL;
