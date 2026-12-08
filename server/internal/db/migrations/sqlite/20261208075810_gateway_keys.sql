-- Add column "gateway_key_id" to table: "usage_requests"
ALTER TABLE `usage_requests` ADD COLUMN `gateway_key_id` text NOT NULL DEFAULT ('');
-- Create "gateway_keys" table
CREATE TABLE `gateway_keys` (`id` text NOT NULL, `created_at` datetime NOT NULL, `created_by` text NOT NULL, `name` text NOT NULL, `secret_hash` text NOT NULL, `expires_at` datetime NULL, `used_at` datetime NULL, `team_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `gateway_keys_teams_gateway_keys` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE);
-- Create index "gateway_keys_secret_hash_key" to table: "gateway_keys"
CREATE UNIQUE INDEX `gateway_keys_secret_hash_key` ON `gateway_keys` (`secret_hash`);
-- Create index "gatewaykey_team_id" to table: "gateway_keys"
CREATE INDEX `gatewaykey_team_id` ON `gateway_keys` (`team_id`);
