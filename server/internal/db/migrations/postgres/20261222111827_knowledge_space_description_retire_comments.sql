-- Modify "knowledge_spaces" table
ALTER TABLE "knowledge_spaces" ADD COLUMN "description" text NULL;
DROP TABLE "knowledge_comments";
