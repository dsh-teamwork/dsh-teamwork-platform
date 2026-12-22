-- Widen first: narrowing before moving existing marks would reject their old values.
ALTER TABLE `seen_marks` MODIFY COLUMN `area` enum('artifacts','knowledge','artifactShares','knowledgeMentions','knowledgeEdits') NOT NULL;
UPDATE seen_marks SET area = 'artifactShares' WHERE area = 'artifacts';
INSERT INTO seen_marks (id, created_at, area, seen_at, team_id, user_id)
SELECT CONCAT('e:', id), created_at, 'knowledgeEdits', seen_at, team_id, user_id FROM seen_marks AS prior WHERE prior.area = 'knowledge'
ON DUPLICATE KEY UPDATE id = seen_marks.id;
UPDATE seen_marks SET area = 'knowledgeMentions' WHERE area = 'knowledge';
ALTER TABLE `seen_marks` MODIFY COLUMN `area` enum('artifactShares','knowledgeMentions','knowledgeEdits') NOT NULL;
-- Create "knowledge_mentions" table
CREATE TABLE IF NOT EXISTS `knowledge_mentions` (`id` varchar(32) NOT NULL, `created_at` datetime(6) NOT NULL, `document_id` varchar(32) NOT NULL, `user_id` varchar(32) NOT NULL, PRIMARY KEY (`id`), UNIQUE INDEX `knowledgemention_document_id_user_id` (`document_id`, `user_id`), INDEX `knowledgemention_user_id_created_at` (`user_id`, `created_at`), CONSTRAINT `knowledge_mentions_knowledge_documents_document` FOREIGN KEY (`document_id`) REFERENCES `knowledge_documents` (`id`) ON UPDATE NO ACTION ON DELETE CASCADE, CONSTRAINT `knowledge_mentions_users_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE NO ACTION ON DELETE CASCADE) CHARSET utf8mb4 COLLATE utf8mb4_bin;
