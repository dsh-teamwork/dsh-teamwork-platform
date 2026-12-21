-- Modify "plugin_grants" table
ALTER TABLE "plugin_grants" ADD COLUMN "access" character varying NOT NULL DEFAULT 'write', ADD COLUMN "team_scope" character varying NOT NULL DEFAULT 'all', ADD COLUMN "oauth_client" character varying NULL, ADD COLUMN "refresh_hash" character varying NULL;
-- Create index "plugin_grants_refresh_hash_key" to table: "plugin_grants"
CREATE UNIQUE INDEX "plugin_grants_refresh_hash_key" ON "plugin_grants" ("refresh_hash");
-- Create "oauth_clients" table
CREATE TABLE "oauth_clients" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "name" character varying NOT NULL, "redirect_uris" jsonb NOT NULL, PRIMARY KEY ("id"));
-- Create "grant_teams" table
CREATE TABLE "grant_teams" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "grant_id" character varying NOT NULL, "team_id" character varying NOT NULL, PRIMARY KEY ("id"), CONSTRAINT "grant_teams_plugin_grants_teams" FOREIGN KEY ("grant_id") REFERENCES "plugin_grants" ("id") ON UPDATE NO ACTION ON DELETE CASCADE, CONSTRAINT "grant_teams_teams_grant_teams" FOREIGN KEY ("team_id") REFERENCES "teams" ("id") ON UPDATE NO ACTION ON DELETE CASCADE);
-- Create index "grantteam_grant_id_team_id" to table: "grant_teams"
CREATE UNIQUE INDEX "grantteam_grant_id_team_id" ON "grant_teams" ("grant_id", "team_id");
-- Create index "grantteam_team_id" to table: "grant_teams"
CREATE INDEX "grantteam_team_id" ON "grant_teams" ("team_id");
