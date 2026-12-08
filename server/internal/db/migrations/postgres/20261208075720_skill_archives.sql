-- Create "skill_archives" table
CREATE TABLE "skill_archives" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "team_id" character varying NOT NULL, "author_id" character varying NOT NULL, "name" character varying NOT NULL, "description" character varying NOT NULL, "sha256" character varying NOT NULL, "size" bigint NOT NULL, "files" jsonb NOT NULL, "published" boolean NOT NULL DEFAULT false, PRIMARY KEY ("id"));
-- Create index "skillarchive_team_id_author_id" to table: "skill_archives"
CREATE INDEX "skillarchive_team_id_author_id" ON "skill_archives" ("team_id", "author_id");
