-- Modify "knowledge_proposals" table
ALTER TABLE "knowledge_proposals" ADD COLUMN "space_id" character varying NOT NULL DEFAULT '', ADD COLUMN "folder_id" character varying NOT NULL DEFAULT '', ADD COLUMN "title" character varying NOT NULL DEFAULT '';
