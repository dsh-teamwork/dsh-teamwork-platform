-- Modify "artifacts" table
ALTER TABLE "artifacts" ADD COLUMN "deleted_at" timestamptz NULL, ADD COLUMN "deleted_by" character varying NOT NULL DEFAULT '';
-- Create index "artifact_deleted_at" to table: "artifacts"
CREATE INDEX "artifact_deleted_at" ON "artifacts" ("deleted_at");
-- Modify "knowledge_documents" table
ALTER TABLE "knowledge_documents" ADD COLUMN "deleted_at" timestamptz NULL, ADD COLUMN "deleted_by" character varying NOT NULL DEFAULT '', ADD COLUMN "deleted_id" character varying NOT NULL DEFAULT '';
-- Create index "knowledgedocument_deleted_at" to table: "knowledge_documents"
CREATE INDEX "knowledgedocument_deleted_at" ON "knowledge_documents" ("deleted_at");
-- Create index "knowledgedocument_space_id_folder_id_title_deleted_id" to table: "knowledge_documents"
CREATE UNIQUE INDEX "knowledgedocument_space_id_folder_id_title_deleted_id" ON "knowledge_documents" ("space_id", "folder_id", "title", "deleted_id");
-- Create "team_activities" table
CREATE TABLE "team_activities" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "team_id" character varying NOT NULL, "user_id" character varying NOT NULL, "subject" character varying NOT NULL, "subject_id" character varying NOT NULL, "space_id" character varying NOT NULL DEFAULT '', "title" character varying NOT NULL DEFAULT '', "action" character varying NOT NULL, "before" character varying NOT NULL DEFAULT '', "after" character varying NOT NULL DEFAULT '', "actor" character varying NOT NULL DEFAULT 'person', "client" character varying NOT NULL DEFAULT 'console', "computer" character varying NOT NULL DEFAULT '', "session_id" character varying NOT NULL DEFAULT '', PRIMARY KEY ("id"));
-- Create index "teamactivity_subject_id_created_at" to table: "team_activities"
CREATE INDEX "teamactivity_subject_id_created_at" ON "team_activities" ("subject_id", "created_at");
-- Create index "teamactivity_team_id_created_at" to table: "team_activities"
CREATE INDEX "teamactivity_team_id_created_at" ON "team_activities" ("team_id", "created_at");
-- A deleted document frees its title: the unique index above replaces this one (ent never drops an index).
DROP INDEX "knowledgedocument_space_id_folder_id_title";
