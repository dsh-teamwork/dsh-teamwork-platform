-- Add column "teams" to table: "relay_hosts"
ALTER TABLE `relay_hosts` ADD COLUMN `teams` json NULL;
