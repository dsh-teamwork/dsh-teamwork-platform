-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_artifact_versions" table
CREATE TABLE `new_artifact_versions` (`id` text NOT NULL, `created_at` datetime NOT NULL, `artifact_id` text NOT NULL, `number` integer NOT NULL, `author_id` text NOT NULL, `note` text NOT NULL DEFAULT (''), `size` integer NOT NULL, `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Copy rows from old table "artifact_versions" to new temporary table "new_artifact_versions"
INSERT INTO `new_artifact_versions` (`id`, `created_at`, `artifact_id`, `number`, `author_id`, `note`, `size`, `computer`, `session_id`) SELECT `id`, `created_at`, `artifact_id`, `number`, `author_id`, `note`, `size`, `computer`, `session_id` FROM `artifact_versions`;
-- Drop "artifact_versions" table after copying rows
DROP TABLE `artifact_versions`;
-- Rename temporary table "new_artifact_versions" to "artifact_versions"
ALTER TABLE `new_artifact_versions` RENAME TO `artifact_versions`;
-- Create index "artifactversion_artifact_id_number" to table: "artifact_versions"
CREATE UNIQUE INDEX `artifactversion_artifact_id_number` ON `artifact_versions` (`artifact_id`, `number`);
-- Create "new_knowledge_proposals" table
CREATE TABLE `new_knowledge_proposals` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `document_id` text NOT NULL, `base_version` integer NOT NULL, `author_id` text NOT NULL, `source` text NOT NULL, `note` text NOT NULL DEFAULT (''), `text` text NOT NULL, `state` text NOT NULL DEFAULT ('pending'), `decided_by` text NOT NULL DEFAULT (''), `decided_at` datetime NULL, `reason` text NOT NULL DEFAULT (''), `version` integer NOT NULL DEFAULT (0), `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), `decided_actor` text NOT NULL DEFAULT ('person'), `decided_client` text NOT NULL DEFAULT ('console'), `decided_computer` text NOT NULL DEFAULT (''), `decided_session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Copy rows from old table "knowledge_proposals" to new temporary table "new_knowledge_proposals"
INSERT INTO `new_knowledge_proposals` (`id`, `created_at`, `team_id`, `document_id`, `base_version`, `author_id`, `source`, `note`, `text`, `state`, `decided_by`, `decided_at`, `reason`, `version`, `computer`, `session_id`) SELECT `id`, `created_at`, `team_id`, `document_id`, `base_version`, `author_id`, `source`, `note`, `text`, `state`, `decided_by`, `decided_at`, `reason`, `version`, `computer`, `session_id` FROM `knowledge_proposals`;
-- Drop "knowledge_proposals" table after copying rows
DROP TABLE `knowledge_proposals`;
-- Rename temporary table "new_knowledge_proposals" to "knowledge_proposals"
ALTER TABLE `new_knowledge_proposals` RENAME TO `knowledge_proposals`;
-- Create index "knowledgeproposal_team_id_state_created_at" to table: "knowledge_proposals"
CREATE INDEX `knowledgeproposal_team_id_state_created_at` ON `knowledge_proposals` (`team_id`, `state`, `created_at`);
-- Create index "knowledgeproposal_document_id_state" to table: "knowledge_proposals"
CREATE INDEX `knowledgeproposal_document_id_state` ON `knowledge_proposals` (`document_id`, `state`);
-- Create "new_knowledge_versions" table
CREATE TABLE `new_knowledge_versions` (`id` text NOT NULL, `created_at` datetime NOT NULL, `document_id` text NOT NULL, `number` integer NOT NULL, `author_id` text NOT NULL, `source` text NOT NULL, `note` text NOT NULL DEFAULT (''), `text` text NOT NULL, `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Copy rows from old table "knowledge_versions" to new temporary table "new_knowledge_versions"
INSERT INTO `new_knowledge_versions` (`id`, `created_at`, `document_id`, `number`, `author_id`, `source`, `note`, `text`, `computer`, `session_id`) SELECT `id`, `created_at`, `document_id`, `number`, `author_id`, `source`, `note`, `text`, `computer`, `session_id` FROM `knowledge_versions`;
-- Drop "knowledge_versions" table after copying rows
DROP TABLE `knowledge_versions`;
-- Rename temporary table "new_knowledge_versions" to "knowledge_versions"
ALTER TABLE `new_knowledge_versions` RENAME TO `knowledge_versions`;
-- Create index "knowledgeversion_document_id_number" to table: "knowledge_versions"
CREATE UNIQUE INDEX `knowledgeversion_document_id_number` ON `knowledge_versions` (`document_id`, `number`);
-- Create "new_knowledge_attachments" table
CREATE TABLE `new_knowledge_attachments` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `document_id` text NOT NULL, `name` text NOT NULL, `content_type` text NOT NULL, `size` integer NOT NULL, `digest` text NOT NULL, `created_by` text NOT NULL, `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Copy rows from old table "knowledge_attachments" to new temporary table "new_knowledge_attachments"
INSERT INTO `new_knowledge_attachments` (`id`, `created_at`, `team_id`, `document_id`, `name`, `content_type`, `size`, `digest`, `created_by`) SELECT `id`, `created_at`, `team_id`, `document_id`, `name`, `content_type`, `size`, `digest`, `created_by` FROM `knowledge_attachments`;
-- Drop "knowledge_attachments" table after copying rows
DROP TABLE `knowledge_attachments`;
-- Rename temporary table "new_knowledge_attachments" to "knowledge_attachments"
ALTER TABLE `new_knowledge_attachments` RENAME TO `knowledge_attachments`;
-- Create index "knowledgeattachment_document_id_name" to table: "knowledge_attachments"
CREATE UNIQUE INDEX `knowledgeattachment_document_id_name` ON `knowledge_attachments` (`document_id`, `name`);
-- Create index "knowledgeattachment_team_id_digest" to table: "knowledge_attachments"
CREATE INDEX `knowledgeattachment_team_id_digest` ON `knowledge_attachments` (`team_id`, `digest`);
-- Create "new_knowledge_comments" table
CREATE TABLE `new_knowledge_comments` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `document_id` text NOT NULL, `parent_id` text NOT NULL DEFAULT (''), `author_id` text NOT NULL, `version` integer NOT NULL, `quote` text NOT NULL DEFAULT (''), `anchor` text NOT NULL DEFAULT (''), `body` text NOT NULL, `resolved_by` text NOT NULL DEFAULT (''), `resolved_at` datetime NULL, `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Copy rows from old table "knowledge_comments" to new temporary table "new_knowledge_comments"
INSERT INTO `new_knowledge_comments` (`id`, `created_at`, `team_id`, `document_id`, `parent_id`, `author_id`, `version`, `quote`, `anchor`, `body`, `resolved_by`, `resolved_at`) SELECT `id`, `created_at`, `team_id`, `document_id`, `parent_id`, `author_id`, `version`, `quote`, `anchor`, `body`, `resolved_by`, `resolved_at` FROM `knowledge_comments`;
-- Drop "knowledge_comments" table after copying rows
DROP TABLE `knowledge_comments`;
-- Rename temporary table "new_knowledge_comments" to "knowledge_comments"
ALTER TABLE `new_knowledge_comments` RENAME TO `knowledge_comments`;
-- Create index "knowledgecomment_document_id_created_at" to table: "knowledge_comments"
CREATE INDEX `knowledgecomment_document_id_created_at` ON `knowledge_comments` (`document_id`, `created_at`);
-- Create index "knowledgecomment_author_id" to table: "knowledge_comments"
CREATE INDEX `knowledgecomment_author_id` ON `knowledge_comments` (`author_id`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
-- A version or proposal from an agent came through the DSH plugin, the only agent client before ADR 0090.
UPDATE `knowledge_versions` SET `actor` = 'agent', `client` = 'plugin' WHERE `source` = 'agent';
UPDATE `knowledge_proposals` SET `actor` = 'agent', `client` = 'plugin' WHERE `source` = 'agent';
-- Every artifact version was published by an agent through the plugin.
-- A restored version, made in the console, names no computer or session.
UPDATE `artifact_versions` SET `actor` = 'agent', `client` = 'plugin' WHERE `computer` <> '' OR `session_id` <> '';
