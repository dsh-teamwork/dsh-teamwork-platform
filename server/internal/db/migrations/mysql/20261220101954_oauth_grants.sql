-- Modify "plugin_grants" table
ALTER TABLE `plugin_grants` ADD COLUMN `access` enum('read','write') NOT NULL DEFAULT "write", ADD COLUMN `team_scope` enum('all','listed') NOT NULL DEFAULT "all", ADD COLUMN `oauth_client` varchar(255) NULL, ADD COLUMN `refresh_hash` varchar(64) NULL, ADD UNIQUE INDEX `refresh_hash` (`refresh_hash`);
-- Create "oauth_clients" table
CREATE TABLE `oauth_clients` (`id` varchar(32) NOT NULL, `created_at` datetime(6) NOT NULL, `name` varchar(400) NOT NULL, `redirect_uris` json NOT NULL, PRIMARY KEY (`id`)) CHARSET utf8mb4 COLLATE utf8mb4_bin;
-- Create "grant_teams" table
CREATE TABLE `grant_teams` (`id` varchar(32) NOT NULL, `created_at` datetime(6) NOT NULL, `grant_id` varchar(32) NOT NULL, `team_id` varchar(32) NOT NULL, PRIMARY KEY (`id`), UNIQUE INDEX `grantteam_grant_id_team_id` (`grant_id`, `team_id`), INDEX `grantteam_team_id` (`team_id`), CONSTRAINT `grant_teams_plugin_grants_teams` FOREIGN KEY (`grant_id`) REFERENCES `plugin_grants` (`id`) ON UPDATE NO ACTION ON DELETE CASCADE, CONSTRAINT `grant_teams_teams_grant_teams` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON UPDATE NO ACTION ON DELETE CASCADE) CHARSET utf8mb4 COLLATE utf8mb4_bin;
