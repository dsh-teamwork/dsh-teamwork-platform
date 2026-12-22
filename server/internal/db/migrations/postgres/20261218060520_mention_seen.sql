-- Modify "knowledge_mentions" table
ALTER TABLE "knowledge_mentions" ADD COLUMN "seen" boolean NOT NULL DEFAULT false;
