-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_team_configs" table
CREATE TABLE `new_team_configs` (`id` text NOT NULL, `created_at` datetime NOT NULL, `updated_at` datetime NOT NULL, `kind` text NOT NULL, `name` text NOT NULL, `model_id` text NULL, `builtin` text NULL, `data` json NOT NULL, `route_owner` text NOT NULL DEFAULT (''), `route_reference` text NOT NULL DEFAULT (''), `version` integer NOT NULL DEFAULT (1), `asset_owner_id` text NOT NULL DEFAULT (''), `asset_archived` bool NOT NULL DEFAULT (false), `asset_owner_withdrawn` bool NOT NULL DEFAULT (false), `recommended_version` integer NOT NULL DEFAULT (0), `team_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `team_configs_teams_configs` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE);
-- Copy rows from old table "team_configs" to new temporary table "new_team_configs"
INSERT INTO `new_team_configs` (`id`, `created_at`, `updated_at`, `kind`, `name`, `model_id`, `builtin`, `data`, `route_owner`, `route_reference`, `version`, `asset_owner_id`, `asset_archived`, `asset_owner_withdrawn`, `team_id`) SELECT `id`, `created_at`, `updated_at`, `kind`, `name`, `model_id`, `builtin`, `data`, `route_owner`, `route_reference`, `version`, `asset_owner_id`, `asset_archived`, `asset_owner_withdrawn`, `team_id` FROM `team_configs`;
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
-- Create "asset_installs" table
CREATE TABLE `asset_installs` (`id` text NOT NULL, `created_at` datetime NOT NULL, `updated_at` datetime NOT NULL, `team_id` text NOT NULL, `user_id` text NOT NULL, `config_id` text NOT NULL, `host_id` text NOT NULL, `mode` text NOT NULL, `version` integer NOT NULL DEFAULT (0), PRIMARY KEY (`id`));
-- Create index "assetinstall_team_id_user_id_config_id_host_id" to table: "asset_installs"
CREATE UNIQUE INDEX `assetinstall_team_id_user_id_config_id_host_id` ON `asset_installs` (`team_id`, `user_id`, `config_id`, `host_id`);
-- Create index "assetinstall_host_id" to table: "asset_installs"
CREATE INDEX `assetinstall_host_id` ON `asset_installs` (`host_id`);
-- Create index "assetinstall_team_id_config_id" to table: "asset_installs"
CREATE INDEX `assetinstall_team_id_config_id` ON `asset_installs` (`team_id`, `config_id`);
-- Every item a member's known computer received keeps reaching it, now as an
-- install on that computer: the team's own unless removed, a member's at their
-- own choice or else at the version the team recommended. Exclusions kept an
-- item off a computer, so they add no row. The team assistant is not an install.
INSERT INTO `asset_installs` (`id`, `created_at`, `updated_at`, `team_id`, `user_id`, `config_id`, `host_id`, `mode`, `version`)
SELECT substr(c.id, 1, 16) || substr(h.id, 1, 16), h.last_seen_at, h.last_seen_at, c.team_id, m.user_id, c.id, h.id,
  CASE WHEN p.mode = 'pinned' OR (p.id IS NULL AND c.asset_owner_id <> '') THEN 'pinned' ELSE 'latest' END,
  CASE WHEN p.mode = 'pinned' THEN p.version WHEN p.id IS NULL AND c.asset_owner_id <> '' THEN d.version ELSE 0 END
FROM `memberships` m
JOIN `team_configs` c ON c.team_id = m.team_id AND c.kind IN ('preset', 'plugin') AND c.builtin IS NULL
JOIN `relay_hosts` h ON h.user_id = m.user_id
LEFT JOIN `asset_selections` p ON p.team_id = c.team_id AND p.config_id = c.id AND p.user_id = m.user_id
LEFT JOIN `asset_selections` d ON d.team_id = c.team_id AND d.config_id = c.id AND d.user_id = ''
WHERE NOT EXISTS (SELECT 1 FROM `asset_exclusions` x WHERE x.team_id = c.team_id AND x.user_id = m.user_id AND x.config_id = c.id AND x.host_id = h.id)
  AND ((c.asset_owner_id = '' AND (p.id IS NULL OR p.mode <> 'removed'))
    OR (c.asset_owner_id <> '' AND (p.mode IN ('latest', 'pinned') OR (p.id IS NULL AND d.version > 0))));
-- A recommendation moves from its row with no member onto the item.
UPDATE `team_configs` SET `recommended_version` = (SELECT d.version FROM `asset_selections` d WHERE d.team_id = `team_configs`.`team_id` AND d.config_id = `team_configs`.`id` AND d.user_id = '')
WHERE `id` IN (SELECT d.config_id FROM `asset_selections` d WHERE d.user_id = '' AND d.version > 0);
-- Drop the choices and exclusions the installs replace.
DROP TABLE `asset_exclusions`;
DROP TABLE `asset_selections`;
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
