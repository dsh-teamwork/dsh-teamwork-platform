-- Create "loops" table
CREATE TABLE "loops" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "updated_at" timestamptz NOT NULL, "team_id" character varying NOT NULL, "owner_id" character varying NOT NULL, "kind" character varying NOT NULL, "title" character varying NOT NULL, "audience" character varying NOT NULL, "state" character varying NOT NULL DEFAULT 'pending', "subject_type" character varying NOT NULL DEFAULT 'none', "subject_id" character varying NOT NULL DEFAULT '', "closed_at" timestamptz NULL, "actor" character varying NOT NULL DEFAULT 'person', "client" character varying NOT NULL DEFAULT 'console', "computer" character varying NOT NULL DEFAULT '', "session_id" character varying NOT NULL DEFAULT '', PRIMARY KEY ("id"));
-- Create index "loop_owner_id_state" to table: "loops"
CREATE INDEX "loop_owner_id_state" ON "loops" ("owner_id", "state");
-- Create index "loop_team_id_state_updated_at" to table: "loops"
CREATE INDEX "loop_team_id_state_updated_at" ON "loops" ("team_id", "state", "updated_at");
-- Create "loop_events" table
CREATE TABLE "loop_events" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "loop_id" character varying NOT NULL, "team_id" character varying NOT NULL, "user_id" character varying NOT NULL, "type" character varying NOT NULL, "body" text NOT NULL, "to_user_id" character varying NOT NULL DEFAULT '', "refs" jsonb NULL, "actor" character varying NOT NULL DEFAULT 'person', "client" character varying NOT NULL DEFAULT 'console', "computer" character varying NOT NULL DEFAULT '', "session_id" character varying NOT NULL DEFAULT '', PRIMARY KEY ("id"));
-- Create index "loopevent_loop_id_created_at" to table: "loop_events"
CREATE INDEX "loopevent_loop_id_created_at" ON "loop_events" ("loop_id", "created_at");
-- Create index "loopevent_team_id" to table: "loop_events"
CREATE INDEX "loopevent_team_id" ON "loop_events" ("team_id");
-- Create "loop_participants" table
CREATE TABLE "loop_participants" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "updated_at" timestamptz NOT NULL, "loop_id" character varying NOT NULL, "team_id" character varying NOT NULL, "user_id" character varying NOT NULL, "role" character varying NOT NULL, "state" character varying NOT NULL DEFAULT 'pending', PRIMARY KEY ("id"));
-- Create index "loopparticipant_loop_id_user_id" to table: "loop_participants"
CREATE UNIQUE INDEX "loopparticipant_loop_id_user_id" ON "loop_participants" ("loop_id", "user_id");
-- Create index "loopparticipant_user_id_state" to table: "loop_participants"
CREATE INDEX "loopparticipant_user_id_state" ON "loop_participants" ("user_id", "state");
