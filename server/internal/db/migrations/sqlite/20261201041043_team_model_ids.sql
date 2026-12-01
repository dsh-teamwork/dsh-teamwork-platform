-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_team_configs" table
CREATE TABLE `new_team_configs` (`id` text NOT NULL, `created_at` datetime NOT NULL, `updated_at` datetime NOT NULL, `kind` text NOT NULL, `name` text NOT NULL, `model_id` text NULL, `builtin` text NULL, `data` json NOT NULL, `route_owner` text NOT NULL DEFAULT (''), `route_reference` text NOT NULL DEFAULT (''), `version` integer NOT NULL DEFAULT (1), `asset_owner_id` text NOT NULL DEFAULT (''), `asset_archived` bool NOT NULL DEFAULT (false), `asset_owner_withdrawn` bool NOT NULL DEFAULT (false), `team_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `team_configs_teams_configs` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE);
-- Copy rows from old table "team_configs" to new temporary table "new_team_configs"
INSERT INTO `new_team_configs` (`id`, `created_at`, `updated_at`, `kind`, `name`, `builtin`, `data`, `route_owner`, `route_reference`, `version`, `asset_owner_id`, `asset_archived`, `asset_owner_withdrawn`, `team_id`) SELECT `id`, `created_at`, `updated_at`, `kind`, `name`, `builtin`, `data`, `route_owner`, `route_reference`, `version`, `asset_owner_id`, `asset_archived`, `asset_owner_withdrawn`, `team_id` FROM `team_configs`;
-- Drop "team_configs" table after copying rows
DROP TABLE `team_configs`;
-- Rename temporary table "new_team_configs" to "team_configs"
ALTER TABLE `new_team_configs` RENAME TO `team_configs`;
-- Create index "teamconfig_team_id_kind_asset_owner_id_name" to table: "team_configs"
CREATE UNIQUE INDEX `teamconfig_team_id_kind_asset_owner_id_name` ON `team_configs` (`team_id`, `kind`, `asset_owner_id`, `name`);
-- Create index "teamconfig_team_id_builtin" to table: "team_configs"
CREATE UNIQUE INDEX `teamconfig_team_id_builtin` ON `team_configs` (`team_id`, `builtin`);
-- Create index "teamconfig_team_id_model_id" to table: "team_configs"
CREATE UNIQUE INDEX `teamconfig_team_id_model_id` ON `team_configs` (`team_id`, `model_id`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
