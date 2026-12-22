-- Modify "knowledge_spaces" table
ALTER TABLE `knowledge_spaces` ADD COLUMN `description` longtext NULL;
DROP TABLE `knowledge_comments`;
