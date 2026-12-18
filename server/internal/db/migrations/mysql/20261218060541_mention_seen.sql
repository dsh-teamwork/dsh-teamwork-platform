-- Modify "knowledge_mentions" table
ALTER TABLE `knowledge_mentions` ADD COLUMN `seen` bool NOT NULL DEFAULT 0;
