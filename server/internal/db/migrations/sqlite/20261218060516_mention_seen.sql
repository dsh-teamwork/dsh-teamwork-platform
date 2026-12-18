-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_knowledge_mentions" table
CREATE TABLE `new_knowledge_mentions` (`id` text NOT NULL, `created_at` datetime NOT NULL, `seen` bool NOT NULL DEFAULT (false), `document_id` text NOT NULL, `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `knowledge_mentions_knowledge_documents_document` FOREIGN KEY (`document_id`) REFERENCES `knowledge_documents` (`id`) ON DELETE CASCADE, CONSTRAINT `knowledge_mentions_users_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE);
-- Copy rows from old table "knowledge_mentions" to new temporary table "new_knowledge_mentions"
INSERT INTO `new_knowledge_mentions` (`id`, `created_at`, `document_id`, `user_id`) SELECT `id`, `created_at`, `document_id`, `user_id` FROM `knowledge_mentions`;
-- Drop "knowledge_mentions" table after copying rows
DROP TABLE `knowledge_mentions`;
-- Rename temporary table "new_knowledge_mentions" to "knowledge_mentions"
ALTER TABLE `new_knowledge_mentions` RENAME TO `knowledge_mentions`;
-- Create index "knowledgemention_document_id_user_id" to table: "knowledge_mentions"
CREATE UNIQUE INDEX `knowledgemention_document_id_user_id` ON `knowledge_mentions` (`document_id`, `user_id`);
-- Create index "knowledgemention_user_id_created_at" to table: "knowledge_mentions"
CREATE INDEX `knowledgemention_user_id_created_at` ON `knowledge_mentions` (`user_id`, `created_at`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
