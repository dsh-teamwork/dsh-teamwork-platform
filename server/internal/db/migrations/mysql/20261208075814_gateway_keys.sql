-- Modify "budget_policies" table
ALTER TABLE `budget_policies` MODIFY COLUMN `scope` enum('team','member','default_member','provider','key') NOT NULL;
-- Modify "budget_windows" table
ALTER TABLE `budget_windows` MODIFY COLUMN `scope` enum('team','member','provider','key') NOT NULL;
-- Modify "usage_requests" table
ALTER TABLE `usage_requests` ADD COLUMN `gateway_key_id` varchar(32) NOT NULL DEFAULT "";
-- Create "gateway_keys" table
CREATE TABLE `gateway_keys` (`id` varchar(32) NOT NULL, `created_at` datetime(6) NOT NULL, `created_by` varchar(32) NOT NULL, `name` varchar(256) NOT NULL, `secret_hash` varchar(64) NOT NULL, `expires_at` datetime(6) NULL, `used_at` datetime(6) NULL, `team_id` varchar(32) NOT NULL, PRIMARY KEY (`id`), INDEX `gatewaykey_team_id` (`team_id`), UNIQUE INDEX `secret_hash` (`secret_hash`), CONSTRAINT `gateway_keys_teams_gateway_keys` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON UPDATE NO ACTION ON DELETE CASCADE) CHARSET utf8mb4 COLLATE utf8mb4_bin;
