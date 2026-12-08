-- Modify "invites" table
ALTER TABLE "invites" ADD COLUMN "inviter_id" character varying NOT NULL DEFAULT '', ADD COLUMN "requires_approval" boolean NOT NULL DEFAULT false;
-- Create "team_join_requests" table
CREATE TABLE "team_join_requests" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "updated_at" timestamptz NOT NULL, "submitted_at" timestamptz NOT NULL, "invite_id" character varying NOT NULL, "inviter_id" character varying NOT NULL, "status" character varying NOT NULL DEFAULT 'pending', "decided_by" character varying NOT NULL DEFAULT '', "decided_at" timestamptz NULL, "team_id" character varying NOT NULL, "user_id" character varying NOT NULL, PRIMARY KEY ("id"), CONSTRAINT "team_join_requests_teams_join_requests" FOREIGN KEY ("team_id") REFERENCES "teams" ("id") ON UPDATE NO ACTION ON DELETE CASCADE, CONSTRAINT "team_join_requests_users_join_requests" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE);
-- Create index "teamjoinrequest_team_id_status" to table: "team_join_requests"
CREATE INDEX "teamjoinrequest_team_id_status" ON "team_join_requests" ("team_id", "status");
-- Create index "teamjoinrequest_team_id_user_id" to table: "team_join_requests"
CREATE UNIQUE INDEX "teamjoinrequest_team_id_user_id" ON "team_join_requests" ("team_id", "user_id");
-- Create index "teamjoinrequest_user_id_status" to table: "team_join_requests"
CREATE INDEX "teamjoinrequest_user_id_status" ON "team_join_requests" ("user_id", "status");
