-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_invites" table
CREATE TABLE `new_invites` (`id` text NOT NULL, `created_at` datetime NOT NULL, `token_hash` text NOT NULL, `inviter_id` text NOT NULL DEFAULT (''), `requires_approval` bool NOT NULL DEFAULT (false), `expires_at` datetime NOT NULL, `used_at` datetime NULL, `team_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `invites_teams_invites` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE);
-- Copy rows from old table "invites" to new temporary table "new_invites"
INSERT INTO `new_invites` (`id`, `created_at`, `token_hash`, `expires_at`, `used_at`, `team_id`) SELECT `id`, `created_at`, `token_hash`, `expires_at`, `used_at`, `team_id` FROM `invites`;
-- Drop "invites" table after copying rows
DROP TABLE `invites`;
-- Rename temporary table "new_invites" to "invites"
ALTER TABLE `new_invites` RENAME TO `invites`;
-- Create index "invites_token_hash_key" to table: "invites"
CREATE UNIQUE INDEX `invites_token_hash_key` ON `invites` (`token_hash`);
-- Create index "invite_team_id" to table: "invites"
CREATE INDEX `invite_team_id` ON `invites` (`team_id`);
-- Create "team_join_requests" table
CREATE TABLE `team_join_requests` (`id` text NOT NULL, `created_at` datetime NOT NULL, `updated_at` datetime NOT NULL, `submitted_at` datetime NOT NULL, `invite_id` text NOT NULL, `inviter_id` text NOT NULL, `status` text NOT NULL DEFAULT ('pending'), `decided_by` text NOT NULL DEFAULT (''), `decided_at` datetime NULL, `team_id` text NOT NULL, `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `team_join_requests_teams_join_requests` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE, CONSTRAINT `team_join_requests_users_join_requests` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE);
-- Create index "teamjoinrequest_team_id_user_id" to table: "team_join_requests"
CREATE UNIQUE INDEX `teamjoinrequest_team_id_user_id` ON `team_join_requests` (`team_id`, `user_id`);
-- Create index "teamjoinrequest_team_id_status" to table: "team_join_requests"
CREATE INDEX `teamjoinrequest_team_id_status` ON `team_join_requests` (`team_id`, `status`);
-- Create index "teamjoinrequest_user_id_status" to table: "team_join_requests"
CREATE INDEX `teamjoinrequest_user_id_status` ON `team_join_requests` (`user_id`, `status`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
