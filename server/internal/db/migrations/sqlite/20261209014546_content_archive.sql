-- Add column "archived_at" to table: "loops"
ALTER TABLE `loops` ADD COLUMN `archived_at` datetime NULL;
-- Create "object_cleanups" table
CREATE TABLE `object_cleanups` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `kind` text NOT NULL, `digests` json NOT NULL, PRIMARY KEY (`id`));
