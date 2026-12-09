-- Modify "loops" table
ALTER TABLE `loops` ADD COLUMN `archived_at` datetime(6) NULL;
-- Create "object_cleanups" table
CREATE TABLE `object_cleanups` (`id` varchar(32) NOT NULL, `created_at` datetime(6) NOT NULL, `team_id` varchar(32) NOT NULL, `kind` varchar(32) NOT NULL, `digests` json NOT NULL, PRIMARY KEY (`id`)) CHARSET utf8mb4 COLLATE utf8mb4_bin;
