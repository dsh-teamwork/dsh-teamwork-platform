-- Modify "loop_participants" table
ALTER TABLE "loop_participants" ADD COLUMN "snoozed_until" timestamptz NULL;
-- Modify "loops" table
ALTER TABLE "loops" ADD COLUMN "due_at" timestamptz NULL, ADD COLUMN "brief" character varying NULL, ADD COLUMN "digest" text NULL;
-- Create "loop_drafts" table
CREATE TABLE "loop_drafts" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "updated_at" timestamptz NOT NULL, "team_id" character varying NOT NULL, "user_id" character varying NOT NULL, "loop_id" character varying NOT NULL DEFAULT '', "kind" character varying NOT NULL DEFAULT 'ask', "title" character varying NOT NULL DEFAULT '', "body" text NOT NULL, "to" jsonb NULL, "everyone" boolean NOT NULL DEFAULT false, "subject_type" character varying NOT NULL DEFAULT 'none', "subject_id" character varying NOT NULL DEFAULT '', "refs" jsonb NULL, "due_at" timestamptz NULL, "actor" character varying NOT NULL DEFAULT 'person', "client" character varying NOT NULL DEFAULT 'console', "computer" character varying NOT NULL DEFAULT '', "session_id" character varying NOT NULL DEFAULT '', PRIMARY KEY ("id"));
-- Create index "loopdraft_user_id_team_id" to table: "loop_drafts"
CREATE INDEX "loopdraft_user_id_team_id" ON "loop_drafts" ("user_id", "team_id");
