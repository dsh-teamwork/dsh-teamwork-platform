-- Create "skill_archives" table
CREATE TABLE `skill_archives` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `author_id` text NOT NULL, `name` text NOT NULL, `description` text NOT NULL, `sha256` text NOT NULL, `size` integer NOT NULL, `files` json NOT NULL, `published` bool NOT NULL DEFAULT (false), PRIMARY KEY (`id`));
-- Create index "skillarchive_team_id_author_id" to table: "skill_archives"
CREATE INDEX `skillarchive_team_id_author_id` ON `skill_archives` (`team_id`, `author_id`);
