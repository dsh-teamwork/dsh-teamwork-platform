-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_plugin_grants" table
CREATE TABLE `new_plugin_grants` (`id` text NOT NULL, `created_at` datetime NOT NULL, `via` text NOT NULL, `client` text NOT NULL DEFAULT (''), `device` text NULL, `used_at` datetime NOT NULL, `access` text NOT NULL DEFAULT ('write'), `team_scope` text NOT NULL DEFAULT ('all'), `oauth_client` text NULL, `refresh_hash` text NULL, `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `plugin_grants_users_plugin_grants` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE);
-- Copy rows from old table "plugin_grants" to new temporary table "new_plugin_grants"
INSERT INTO `new_plugin_grants` (`id`, `created_at`, `via`, `client`, `device`, `used_at`, `user_id`) SELECT `id`, `created_at`, `via`, `client`, `device`, `used_at`, `user_id` FROM `plugin_grants`;
-- Drop "plugin_grants" table after copying rows
DROP TABLE `plugin_grants`;
-- Rename temporary table "new_plugin_grants" to "plugin_grants"
ALTER TABLE `new_plugin_grants` RENAME TO `plugin_grants`;
-- Create index "plugin_grants_refresh_hash_key" to table: "plugin_grants"
CREATE UNIQUE INDEX `plugin_grants_refresh_hash_key` ON `plugin_grants` (`refresh_hash`);
-- Create index "plugingrant_user_id" to table: "plugin_grants"
CREATE INDEX `plugingrant_user_id` ON `plugin_grants` (`user_id`);
-- Create "grant_teams" table
CREATE TABLE `grant_teams` (`id` text NOT NULL, `created_at` datetime NOT NULL, `grant_id` text NOT NULL, `team_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `grant_teams_plugin_grants_teams` FOREIGN KEY (`grant_id`) REFERENCES `plugin_grants` (`id`) ON DELETE CASCADE, CONSTRAINT `grant_teams_teams_grant_teams` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE);
-- Create index "grantteam_grant_id_team_id" to table: "grant_teams"
CREATE UNIQUE INDEX `grantteam_grant_id_team_id` ON `grant_teams` (`grant_id`, `team_id`);
-- Create index "grantteam_team_id" to table: "grant_teams"
CREATE INDEX `grantteam_team_id` ON `grant_teams` (`team_id`);
-- Create "oauth_clients" table
CREATE TABLE `oauth_clients` (`id` text NOT NULL, `created_at` datetime NOT NULL, `name` text NOT NULL, `redirect_uris` json NOT NULL, PRIMARY KEY (`id`));
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
