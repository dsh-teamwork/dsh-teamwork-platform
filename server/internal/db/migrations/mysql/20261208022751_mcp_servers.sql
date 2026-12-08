-- Modify "config_revisions" table
ALTER TABLE `config_revisions` MODIFY COLUMN `kind` enum('model','preset','plugin','skill','mcp') NOT NULL;
-- Modify "team_configs" table
ALTER TABLE `team_configs` MODIFY COLUMN `kind` enum('model','preset','plugin','skill','mcp') NOT NULL;
