-- Team presets and the team assistant are gone (ADR 0112): their installs,
-- archived submissions, revisions and rows, then the column that marked the
-- assistant.
DELETE FROM `asset_installs` WHERE `config_id` IN (SELECT `id` FROM `team_configs` WHERE `kind` = 'preset');
DELETE FROM `resource_submissions` WHERE `config_id` IN (SELECT `id` FROM `team_configs` WHERE `kind` = 'preset') OR json_extract(`proposal`, '$.kind') = 'preset';
DELETE FROM `config_revisions` WHERE `kind` = 'preset';
DELETE FROM `team_configs` WHERE `kind` = 'preset';
DROP INDEX `teamconfig_team_id_builtin`;
ALTER TABLE `team_configs` DROP COLUMN `builtin`;
ALTER TABLE `config_revisions` DROP COLUMN `builtin`;
