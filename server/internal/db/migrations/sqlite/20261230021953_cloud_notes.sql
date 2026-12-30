-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_memberships" table
CREATE TABLE `new_memberships` (`id` text NOT NULL, `created_at` datetime NOT NULL, `role` text NOT NULL, `cloud_notes` bool NOT NULL DEFAULT (false), `team_id` text NOT NULL, `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `memberships_teams_memberships` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE, CONSTRAINT `memberships_users_memberships` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE);
-- Copy rows from old table "memberships" to new temporary table "new_memberships"
INSERT INTO `new_memberships` (`id`, `created_at`, `role`, `team_id`, `user_id`) SELECT `id`, `created_at`, `role`, `team_id`, `user_id` FROM `memberships`;
-- Drop "memberships" table after copying rows
DROP TABLE `memberships`;
-- Rename temporary table "new_memberships" to "memberships"
ALTER TABLE `new_memberships` RENAME TO `memberships`;
-- Create index "membership_user_id_team_id" to table: "memberships"
CREATE UNIQUE INDEX `membership_user_id_team_id` ON `memberships` (`user_id`, `team_id`);
-- Create index "membership_team_id" to table: "memberships"
CREATE INDEX `membership_team_id` ON `memberships` (`team_id`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
