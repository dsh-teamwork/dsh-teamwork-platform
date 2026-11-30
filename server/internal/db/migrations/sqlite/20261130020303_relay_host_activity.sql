-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_relay_hosts" table
CREATE TABLE `new_relay_hosts` (`id` text NOT NULL, `created_at` datetime NOT NULL, `user_id` text NOT NULL, `client_id` text NOT NULL, `name` text NOT NULL, `dsh_version` text NOT NULL, `os` text NULL, `plugin_version` text NULL, `last_seen_at` datetime NOT NULL, `presence_expires_at` datetime NULL, `grant_id` text NULL, PRIMARY KEY (`id`));
-- Copy rows from old table "relay_hosts" to new temporary table "new_relay_hosts"
INSERT INTO `new_relay_hosts` (`id`, `created_at`, `user_id`, `client_id`, `name`, `dsh_version`, `os`, `plugin_version`, `last_seen_at`, `grant_id`) SELECT `id`, `created_at`, `user_id`, `client_id`, `name`, `dsh_version`, `os`, `plugin_version`, `last_seen_at`, `grant_id` FROM `relay_hosts`;
-- Drop "relay_hosts" table after copying rows
DROP TABLE `relay_hosts`;
-- Rename temporary table "new_relay_hosts" to "relay_hosts"
ALTER TABLE `new_relay_hosts` RENAME TO `relay_hosts`;
-- Create index "relay_hosts_user_client" to table: "relay_hosts"
CREATE UNIQUE INDEX `relay_hosts_user_client` ON `relay_hosts` (`user_id`, `client_id`);
-- Create index "relay_hosts_presence" to table: "relay_hosts"
CREATE INDEX `relay_hosts_presence` ON `relay_hosts` (`presence_expires_at`);
-- Create "relay_host_collections" table
CREATE TABLE `relay_host_collections` (`id` text NOT NULL, `created_at` datetime NOT NULL, PRIMARY KEY (`id`));
-- Create "relay_host_days" table
CREATE TABLE `relay_host_days` (`id` text NOT NULL, `created_at` datetime NOT NULL, `host_id` text NOT NULL, `day` datetime NOT NULL, `first_seen_at` datetime NOT NULL, `last_seen_at` datetime NOT NULL, `dsh_version` text NOT NULL, `plugin_version` text NULL, `os` text NULL, PRIMARY KEY (`id`));
-- Create index "relay_host_days_day_host" to table: "relay_host_days"
CREATE UNIQUE INDEX `relay_host_days_day_host` ON `relay_host_days` (`day`, `host_id`);
-- Create index "relay_host_days_host" to table: "relay_host_days"
CREATE INDEX `relay_host_days_host` ON `relay_host_days` (`host_id`);
-- Create index "relay_host_days_day" to table: "relay_host_days"
CREATE INDEX `relay_host_days_day` ON `relay_host_days` (`day`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
