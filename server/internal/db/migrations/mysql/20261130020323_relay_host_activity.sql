-- Modify "relay_hosts" table
ALTER TABLE `relay_hosts` ADD COLUMN `presence_expires_at` datetime(6) NULL, ADD INDEX `relay_hosts_presence` (`presence_expires_at`);
-- Create "relay_host_collections" table
CREATE TABLE `relay_host_collections` (`id` varchar(32) NOT NULL, `created_at` datetime(6) NOT NULL, PRIMARY KEY (`id`)) CHARSET utf8mb4 COLLATE utf8mb4_bin;
-- Create "relay_host_days" table
CREATE TABLE `relay_host_days` (`id` varchar(32) NOT NULL, `created_at` datetime(6) NOT NULL, `host_id` varchar(32) NOT NULL, `day` datetime(6) NOT NULL, `first_seen_at` datetime(6) NOT NULL, `last_seen_at` datetime(6) NOT NULL, `dsh_version` varchar(160) NOT NULL, `plugin_version` varchar(160) NULL, `os` enum('macos','windows','linux') NULL, PRIMARY KEY (`id`), INDEX `relay_host_days_day` (`day`), UNIQUE INDEX `relay_host_days_day_host` (`day`, `host_id`), INDEX `relay_host_days_host` (`host_id`)) CHARSET utf8mb4 COLLATE utf8mb4_bin;
