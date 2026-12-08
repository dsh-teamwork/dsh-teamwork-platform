-- Add column "due_at" to table: "loops"
ALTER TABLE `loops` ADD COLUMN `due_at` datetime NULL;
-- Add column "brief" to table: "loops"
ALTER TABLE `loops` ADD COLUMN `brief` text NULL;
-- Add column "digest" to table: "loops"
ALTER TABLE `loops` ADD COLUMN `digest` text NULL;
-- Add column "snoozed_until" to table: "loop_participants"
ALTER TABLE `loop_participants` ADD COLUMN `snoozed_until` datetime NULL;
-- Create "loop_drafts" table
CREATE TABLE `loop_drafts` (`id` text NOT NULL, `created_at` datetime NOT NULL, `updated_at` datetime NOT NULL, `team_id` text NOT NULL, `user_id` text NOT NULL, `loop_id` text NOT NULL DEFAULT (''), `kind` text NOT NULL DEFAULT ('ask'), `title` text NOT NULL DEFAULT (''), `body` text NOT NULL, `to` json NULL, `everyone` bool NOT NULL DEFAULT (false), `subject_type` text NOT NULL DEFAULT ('none'), `subject_id` text NOT NULL DEFAULT (''), `refs` json NULL, `due_at` datetime NULL, `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Create index "loopdraft_user_id_team_id" to table: "loop_drafts"
CREATE INDEX `loopdraft_user_id_team_id` ON `loop_drafts` (`user_id`, `team_id`);
