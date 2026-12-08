-- Modify "usage_requests" table
ALTER TABLE "usage_requests" ADD COLUMN "gateway_key_id" character varying NOT NULL DEFAULT '';
-- Create "gateway_keys" table
CREATE TABLE "gateway_keys" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "created_by" character varying NOT NULL, "name" character varying NOT NULL, "secret_hash" character varying NOT NULL, "expires_at" timestamptz NULL, "used_at" timestamptz NULL, "team_id" character varying NOT NULL, PRIMARY KEY ("id"), CONSTRAINT "gateway_keys_teams_gateway_keys" FOREIGN KEY ("team_id") REFERENCES "teams" ("id") ON UPDATE NO ACTION ON DELETE CASCADE);
-- Create index "gateway_keys_secret_hash_key" to table: "gateway_keys"
CREATE UNIQUE INDEX "gateway_keys_secret_hash_key" ON "gateway_keys" ("secret_hash");
-- Create index "gatewaykey_team_id" to table: "gateway_keys"
CREATE INDEX "gatewaykey_team_id" ON "gateway_keys" ("team_id");
