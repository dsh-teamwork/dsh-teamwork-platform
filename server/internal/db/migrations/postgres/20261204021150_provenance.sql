-- Modify "artifact_versions" table
ALTER TABLE "artifact_versions" ADD COLUMN "actor" character varying NOT NULL DEFAULT 'person', ADD COLUMN "client" character varying NOT NULL DEFAULT 'console';
-- Modify "knowledge_attachments" table
ALTER TABLE "knowledge_attachments" ADD COLUMN "actor" character varying NOT NULL DEFAULT 'person', ADD COLUMN "client" character varying NOT NULL DEFAULT 'console', ADD COLUMN "computer" character varying NOT NULL DEFAULT '', ADD COLUMN "session_id" character varying NOT NULL DEFAULT '';
-- Modify "knowledge_comments" table
ALTER TABLE "knowledge_comments" ADD COLUMN "actor" character varying NOT NULL DEFAULT 'person', ADD COLUMN "client" character varying NOT NULL DEFAULT 'console', ADD COLUMN "computer" character varying NOT NULL DEFAULT '', ADD COLUMN "session_id" character varying NOT NULL DEFAULT '';
-- Modify "knowledge_proposals" table
ALTER TABLE "knowledge_proposals" ADD COLUMN "actor" character varying NOT NULL DEFAULT 'person', ADD COLUMN "client" character varying NOT NULL DEFAULT 'console', ADD COLUMN "decided_actor" character varying NOT NULL DEFAULT 'person', ADD COLUMN "decided_client" character varying NOT NULL DEFAULT 'console', ADD COLUMN "decided_computer" character varying NOT NULL DEFAULT '', ADD COLUMN "decided_session_id" character varying NOT NULL DEFAULT '';
-- Modify "knowledge_versions" table
ALTER TABLE "knowledge_versions" ADD COLUMN "actor" character varying NOT NULL DEFAULT 'person', ADD COLUMN "client" character varying NOT NULL DEFAULT 'console';
-- A version or proposal from an agent came through the DSH plugin, the only agent client before ADR 0090.
UPDATE "knowledge_versions" SET "actor" = 'agent', "client" = 'plugin' WHERE "source" = 'agent';
UPDATE "knowledge_proposals" SET "actor" = 'agent', "client" = 'plugin' WHERE "source" = 'agent';
-- Every artifact version was published by an agent through the plugin.
-- A restored version, made in the console, names no computer or session.
UPDATE "artifact_versions" SET "actor" = 'agent', "client" = 'plugin' WHERE "computer" <> '' OR "session_id" <> '';
