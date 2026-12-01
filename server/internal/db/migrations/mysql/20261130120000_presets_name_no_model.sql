-- Modify "usage_requests" table
ALTER TABLE `usage_requests` DROP COLUMN `submitted_config_id`;
-- A preset names no model (ADR 0079)
UPDATE `team_configs` SET `data` = JSON_REMOVE(`data`, '$.inheritModel', '$.provider', '$.model', '$.contextWindow', '$.maxTokens', '$.modelConfigId') WHERE `kind` = 'preset';
UPDATE `config_revisions` SET `data` = JSON_REMOVE(`data`, '$.inheritModel', '$.provider', '$.model', '$.contextWindow', '$.maxTokens', '$.modelConfigId') WHERE `kind` = 'preset';
UPDATE `resource_submissions` SET `proposal` = JSON_REMOVE(`proposal`, '$.data.inheritModel', '$.data.provider', '$.data.model', '$.data.contextWindow', '$.data.maxTokens', '$.data.modelConfigId') WHERE JSON_UNQUOTE(JSON_EXTRACT(`proposal`, '$.kind')) = 'preset';
