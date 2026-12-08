-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_knowledge_proposals" table
CREATE TABLE `new_knowledge_proposals` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `document_id` text NOT NULL, `space_id` text NOT NULL DEFAULT (''), `folder_id` text NOT NULL DEFAULT (''), `title` text NOT NULL DEFAULT (''), `base_version` integer NOT NULL, `author_id` text NOT NULL, `note` text NOT NULL DEFAULT (''), `text` text NOT NULL, `state` text NOT NULL DEFAULT ('pending'), `decided_by` text NOT NULL DEFAULT (''), `decided_at` datetime NULL, `reason` text NOT NULL DEFAULT (''), `version` integer NOT NULL DEFAULT (0), `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), `decided_actor` text NOT NULL DEFAULT ('person'), `decided_client` text NOT NULL DEFAULT ('console'), `decided_computer` text NOT NULL DEFAULT (''), `decided_session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Copy rows from old table "knowledge_proposals" to new temporary table "new_knowledge_proposals"
INSERT INTO `new_knowledge_proposals` (`id`, `created_at`, `team_id`, `document_id`, `base_version`, `author_id`, `note`, `text`, `state`, `decided_by`, `decided_at`, `reason`, `version`, `actor`, `client`, `computer`, `session_id`, `decided_actor`, `decided_client`, `decided_computer`, `decided_session_id`) SELECT `id`, `created_at`, `team_id`, `document_id`, `base_version`, `author_id`, `note`, `text`, `state`, `decided_by`, `decided_at`, `reason`, `version`, `actor`, `client`, `computer`, `session_id`, `decided_actor`, `decided_client`, `decided_computer`, `decided_session_id` FROM `knowledge_proposals`;
-- Drop "knowledge_proposals" table after copying rows
DROP TABLE `knowledge_proposals`;
-- Rename temporary table "new_knowledge_proposals" to "knowledge_proposals"
ALTER TABLE `new_knowledge_proposals` RENAME TO `knowledge_proposals`;
-- Create index "knowledgeproposal_team_id_state_created_at" to table: "knowledge_proposals"
CREATE INDEX `knowledgeproposal_team_id_state_created_at` ON `knowledge_proposals` (`team_id`, `state`, `created_at`);
-- Create index "knowledgeproposal_document_id_state" to table: "knowledge_proposals"
CREATE INDEX `knowledgeproposal_document_id_state` ON `knowledge_proposals` (`document_id`, `state`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
