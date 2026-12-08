-- Create "gateway_keys" table
CREATE TABLE `gateway_keys` (`id` text NOT NULL, `created_at` datetime NOT NULL, `name` text NOT NULL, `secret_hash` text NOT NULL, `expires_at` datetime NULL, `used_at` datetime NULL, `team_id` text NOT NULL, `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `gateway_keys_teams_gateway_keys` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE, CONSTRAINT `gateway_keys_users_gateway_keys` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE);
-- Create index "gateway_keys_secret_hash_key" to table: "gateway_keys"
CREATE UNIQUE INDEX `gateway_keys_secret_hash_key` ON `gateway_keys` (`secret_hash`);
-- Create index "gatewaykey_team_id_user_id" to table: "gateway_keys"
CREATE INDEX `gatewaykey_team_id_user_id` ON `gateway_keys` (`team_id`, `user_id`);
