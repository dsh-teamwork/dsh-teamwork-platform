-- Modify "usage_requests" table
ALTER TABLE "usage_requests" DROP COLUMN "submitted_config_id";
-- A preset names no model (ADR 0079)
UPDATE "team_configs" SET "data" = "data" - ARRAY['inheritModel', 'provider', 'model', 'contextWindow', 'maxTokens', 'modelConfigId'] WHERE "kind" = 'preset';
UPDATE "config_revisions" SET "data" = "data" - ARRAY['inheritModel', 'provider', 'model', 'contextWindow', 'maxTokens', 'modelConfigId'] WHERE "kind" = 'preset';
UPDATE "resource_submissions" SET "proposal" = jsonb_set("proposal", '{data}', ("proposal" -> 'data') - ARRAY['inheritModel', 'provider', 'model', 'contextWindow', 'maxTokens', 'modelConfigId']) WHERE "proposal" ->> 'kind' = 'preset' AND jsonb_typeof("proposal" -> 'data') = 'object';
