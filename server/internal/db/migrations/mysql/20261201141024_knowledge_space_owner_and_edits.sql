-- Modify "knowledge_spaces" table
ALTER TABLE `knowledge_spaces` ADD COLUMN `owner_id` varchar(32) NOT NULL DEFAULT "", ADD COLUMN `edits` enum('direct','review') NOT NULL DEFAULT "direct";
-- A space is answered for by its creator until an editor names another (ADR 0081).
UPDATE `knowledge_spaces` SET `owner_id` = `created_by`;
-- Spaces made before ADR 0081 keep what they did: a change from an agent is a proposal.
UPDATE `knowledge_spaces` SET `edits` = 'review';
