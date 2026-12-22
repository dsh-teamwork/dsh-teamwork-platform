-- Add column "description" to table: "knowledge_spaces"
ALTER TABLE `knowledge_spaces` ADD COLUMN `description` text NULL;
DROP TABLE `knowledge_comments`;
