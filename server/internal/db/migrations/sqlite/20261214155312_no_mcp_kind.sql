-- Team MCP templates are gone (docs/adr/0108-team-mcp-templates-are-removed.md): their rows go first
DELETE FROM `asset_installs` WHERE `config_id` IN (SELECT `id` FROM `team_configs` WHERE `kind` = 'mcp');
DELETE FROM `resource_submissions` WHERE `config_id` IN (SELECT `config_id` FROM `config_revisions` WHERE `kind` = 'mcp');
DELETE FROM `config_revisions` WHERE `kind` = 'mcp';
DELETE FROM `team_configs` WHERE `kind` = 'mcp';
