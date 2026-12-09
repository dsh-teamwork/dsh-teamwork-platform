-- Create "seen_marks" table
CREATE TABLE "seen_marks" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "area" character varying NOT NULL, "seen_at" timestamptz NOT NULL, "team_id" character varying NOT NULL, "user_id" character varying NOT NULL, PRIMARY KEY ("id"), CONSTRAINT "seen_marks_teams_seen_marks" FOREIGN KEY ("team_id") REFERENCES "teams" ("id") ON UPDATE NO ACTION ON DELETE CASCADE, CONSTRAINT "seen_marks_users_seen_marks" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE);
-- Create index "seenmark_user_id_team_id_area" to table: "seen_marks"
CREATE UNIQUE INDEX "seenmark_user_id_team_id_area" ON "seen_marks" ("user_id", "team_id", "area");
