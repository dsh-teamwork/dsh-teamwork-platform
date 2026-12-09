-- Modify "loops" table
ALTER TABLE "loops" ADD COLUMN "archived_at" timestamptz NULL;
-- Create "object_cleanups" table
CREATE TABLE "object_cleanups" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "team_id" character varying NOT NULL, "kind" character varying NOT NULL, "digests" jsonb NOT NULL, PRIMARY KEY ("id"));
