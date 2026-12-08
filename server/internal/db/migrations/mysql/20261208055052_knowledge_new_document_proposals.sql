-- Modify "knowledge_proposals" table
ALTER TABLE `knowledge_proposals` ADD COLUMN `space_id` varchar(32) NOT NULL DEFAULT "", ADD COLUMN `folder_id` varchar(32) NOT NULL DEFAULT "", ADD COLUMN `title` varchar(480) NOT NULL DEFAULT "";
