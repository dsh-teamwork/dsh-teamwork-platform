-- Modify "config_revisions" table
ALTER TABLE `config_revisions` MODIFY COLUMN `kind` enum('model','preset','plugin','skill') NOT NULL;
-- Modify "team_configs" table
ALTER TABLE `team_configs` MODIFY COLUMN `kind` enum('model','preset','plugin','skill') NOT NULL;
-- Create "skill_archives" table
CREATE TABLE `skill_archives` (`id` varchar(32) NOT NULL, `created_at` datetime(6) NOT NULL, `team_id` varchar(32) NOT NULL, `author_id` varchar(32) NOT NULL, `name` varchar(64) NOT NULL, `description` varchar(4096) NOT NULL, `sha256` varchar(64) NOT NULL, `size` bigint NOT NULL, `files` json NOT NULL, `published` bool NOT NULL DEFAULT 0, PRIMARY KEY (`id`), INDEX `skillarchive_team_id_author_id` (`team_id`, `author_id`)) CHARSET utf8mb4 COLLATE utf8mb4_bin;
