-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_artifacts" table
CREATE TABLE `new_artifacts` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `owner_id` text NOT NULL, `kind` text NOT NULL, `title` text NOT NULL, `sharing` text NOT NULL DEFAULT ('private'), `current_version` integer NOT NULL, `updated_at` datetime NOT NULL, `deleted_at` datetime NULL, `deleted_by` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Copy rows from old table "artifacts" to new temporary table "new_artifacts"
INSERT INTO `new_artifacts` (`id`, `created_at`, `team_id`, `owner_id`, `kind`, `title`, `sharing`, `current_version`, `updated_at`) SELECT `id`, `created_at`, `team_id`, `owner_id`, `kind`, `title`, `sharing`, `current_version`, `updated_at` FROM `artifacts`;
-- Drop "artifacts" table after copying rows
DROP TABLE `artifacts`;
-- Rename temporary table "new_artifacts" to "artifacts"
ALTER TABLE `new_artifacts` RENAME TO `artifacts`;
-- Create index "artifact_team_id_owner_id_updated_at" to table: "artifacts"
CREATE INDEX `artifact_team_id_owner_id_updated_at` ON `artifacts` (`team_id`, `owner_id`, `updated_at`);
-- Create index "artifact_team_id_sharing_updated_at" to table: "artifacts"
CREATE INDEX `artifact_team_id_sharing_updated_at` ON `artifacts` (`team_id`, `sharing`, `updated_at`);
-- Create index "artifact_deleted_at" to table: "artifacts"
CREATE INDEX `artifact_deleted_at` ON `artifacts` (`deleted_at`);
-- Create "new_knowledge_documents" table
CREATE TABLE `new_knowledge_documents` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `space_id` text NOT NULL, `folder_id` text NOT NULL DEFAULT (''), `title` text NOT NULL, `icon` text NOT NULL DEFAULT (''), `current_version` integer NOT NULL, `updated_at` datetime NOT NULL, `deleted_at` datetime NULL, `deleted_by` text NOT NULL DEFAULT (''), `deleted_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Copy rows from old table "knowledge_documents" to new temporary table "new_knowledge_documents"
INSERT INTO `new_knowledge_documents` (`id`, `created_at`, `team_id`, `space_id`, `folder_id`, `title`, `icon`, `current_version`, `updated_at`) SELECT `id`, `created_at`, `team_id`, `space_id`, `folder_id`, `title`, `icon`, `current_version`, `updated_at` FROM `knowledge_documents`;
-- Drop "knowledge_documents" table after copying rows
DROP TABLE `knowledge_documents`;
-- Rename temporary table "new_knowledge_documents" to "knowledge_documents"
ALTER TABLE `new_knowledge_documents` RENAME TO `knowledge_documents`;
-- Create index "knowledgedocument_space_id_folder_id_title_deleted_id" to table: "knowledge_documents"
CREATE UNIQUE INDEX `knowledgedocument_space_id_folder_id_title_deleted_id` ON `knowledge_documents` (`space_id`, `folder_id`, `title`, `deleted_id`);
-- Create index "knowledgedocument_team_id_updated_at" to table: "knowledge_documents"
CREATE INDEX `knowledgedocument_team_id_updated_at` ON `knowledge_documents` (`team_id`, `updated_at`);
-- Create index "knowledgedocument_deleted_at" to table: "knowledge_documents"
CREATE INDEX `knowledgedocument_deleted_at` ON `knowledge_documents` (`deleted_at`);
-- Create "team_activities" table
CREATE TABLE `team_activities` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `user_id` text NOT NULL, `subject` text NOT NULL, `subject_id` text NOT NULL, `space_id` text NOT NULL DEFAULT (''), `title` text NOT NULL DEFAULT (''), `action` text NOT NULL, `before` text NOT NULL DEFAULT (''), `after` text NOT NULL DEFAULT (''), `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Create index "teamactivity_team_id_created_at" to table: "team_activities"
CREATE INDEX `teamactivity_team_id_created_at` ON `team_activities` (`team_id`, `created_at`);
-- Create index "teamactivity_subject_id_created_at" to table: "team_activities"
CREATE INDEX `teamactivity_subject_id_created_at` ON `team_activities` (`subject_id`, `created_at`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
