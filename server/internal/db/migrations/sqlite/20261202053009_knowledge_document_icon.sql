-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_knowledge_documents" table
CREATE TABLE `new_knowledge_documents` (`id` text NOT NULL, `created_at` datetime NOT NULL, `team_id` text NOT NULL, `space_id` text NOT NULL, `folder_id` text NOT NULL DEFAULT (''), `title` text NOT NULL, `icon` text NOT NULL DEFAULT (''), `current_version` integer NOT NULL, `updated_at` datetime NOT NULL, PRIMARY KEY (`id`));
-- Copy rows from old table "knowledge_documents" to new temporary table "new_knowledge_documents"
INSERT INTO `new_knowledge_documents` (`id`, `created_at`, `team_id`, `space_id`, `folder_id`, `title`, `current_version`, `updated_at`) SELECT `id`, `created_at`, `team_id`, `space_id`, `folder_id`, `title`, `current_version`, `updated_at` FROM `knowledge_documents`;
-- Drop "knowledge_documents" table after copying rows
DROP TABLE `knowledge_documents`;
-- Rename temporary table "new_knowledge_documents" to "knowledge_documents"
ALTER TABLE `new_knowledge_documents` RENAME TO `knowledge_documents`;
-- Create index "knowledgedocument_space_id_folder_id_title" to table: "knowledge_documents"
CREATE UNIQUE INDEX `knowledgedocument_space_id_folder_id_title` ON `knowledge_documents` (`space_id`, `folder_id`, `title`);
-- Create index "knowledgedocument_team_id_updated_at" to table: "knowledge_documents"
CREATE INDEX `knowledgedocument_team_id_updated_at` ON `knowledge_documents` (`team_id`, `updated_at`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
