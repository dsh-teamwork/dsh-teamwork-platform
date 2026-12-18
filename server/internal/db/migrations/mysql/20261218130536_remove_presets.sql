-- Team presets and the team assistant are gone (ADR 0108): their installs,
-- archived submissions, revisions and rows, then the column that marked the
-- assistant and the kind itself.
DELETE FROM `asset_installs` WHERE `config_id` IN (SELECT `id` FROM `team_configs` WHERE `kind` = 'preset');
DELETE FROM `resource_submissions` WHERE `config_id` IN (SELECT `id` FROM `team_configs` WHERE `kind` = 'preset') OR JSON_UNQUOTE(JSON_EXTRACT(`proposal`, '$.kind')) = 'preset';
DELETE FROM `config_revisions` WHERE `kind` = 'preset';
DELETE FROM `team_configs` WHERE `kind` = 'preset';
DROP INDEX `teamconfig_team_id_builtin` ON `team_configs`;
ALTER TABLE `team_configs` DROP COLUMN `builtin`;
ALTER TABLE `config_revisions` DROP COLUMN `builtin`;
-- Modify "config_revisions" table
ALTER TABLE `config_revisions` MODIFY COLUMN `kind` enum('model','plugin','skill','mcp') NOT NULL;
-- Modify "team_configs" table
ALTER TABLE `team_configs` MODIFY COLUMN `kind` enum('model','plugin','skill','mcp') NOT NULL;
