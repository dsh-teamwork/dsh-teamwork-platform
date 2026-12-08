-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_invites" table
CREATE TABLE `new_invites` (`id` text NOT NULL, `created_at` datetime NOT NULL, `token_hash` text NOT NULL, `inviter_id` text NOT NULL DEFAULT (''), `expires_at` datetime NOT NULL, `used_at` datetime NULL, `team_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `invites_teams_invites` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE);
-- Copy rows from old table "invites" to new temporary table "new_invites"
INSERT INTO `new_invites` (`id`, `created_at`, `token_hash`, `inviter_id`, `expires_at`, `used_at`, `team_id`) SELECT `id`, `created_at`, `token_hash`, `inviter_id`, `expires_at`, `used_at`, `team_id` FROM `invites`;
-- Drop "invites" table after copying rows
DROP TABLE `invites`;
-- Rename temporary table "new_invites" to "invites"
ALTER TABLE `new_invites` RENAME TO `invites`;
-- Create index "invites_token_hash_key" to table: "invites"
CREATE UNIQUE INDEX `invites_token_hash_key` ON `invites` (`token_hash`);
-- Create index "invite_team_id" to table: "invites"
CREATE INDEX `invite_team_id` ON `invites` (`team_id`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
