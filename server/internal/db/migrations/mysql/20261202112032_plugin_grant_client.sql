-- Modify "plugin_grants" table
ALTER TABLE `plugin_grants` ADD COLUMN `client` varchar(16) NOT NULL DEFAULT "";
