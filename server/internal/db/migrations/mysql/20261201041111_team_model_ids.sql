-- Modify "team_configs" table
ALTER TABLE `team_configs` ADD COLUMN `model_id` varchar(256) NULL, ADD UNIQUE INDEX `teamconfig_team_id_model_id` (`team_id`, `model_id`);
