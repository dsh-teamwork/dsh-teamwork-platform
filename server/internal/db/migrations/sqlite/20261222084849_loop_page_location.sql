-- Add column "subject_location" to table: "loops"
ALTER TABLE `loops` ADD COLUMN `subject_location` json NULL;
-- Add column "subject_location" to table: "loop_drafts"
ALTER TABLE `loop_drafts` ADD COLUMN `subject_location` json NULL;
