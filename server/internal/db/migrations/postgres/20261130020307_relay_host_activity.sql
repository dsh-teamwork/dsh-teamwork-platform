-- Modify "relay_hosts" table
ALTER TABLE "relay_hosts" ADD COLUMN "presence_expires_at" timestamptz NULL;
-- Create index "relay_hosts_presence" to table: "relay_hosts"
CREATE INDEX "relay_hosts_presence" ON "relay_hosts" ("presence_expires_at");
-- Create "relay_host_collections" table
CREATE TABLE "relay_host_collections" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, PRIMARY KEY ("id"));
-- Create "relay_host_days" table
CREATE TABLE "relay_host_days" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "host_id" character varying NOT NULL, "day" timestamptz NOT NULL, "first_seen_at" timestamptz NOT NULL, "last_seen_at" timestamptz NOT NULL, "dsh_version" character varying NOT NULL, "plugin_version" character varying NULL, "os" character varying NULL, PRIMARY KEY ("id"));
-- Create index "relay_host_days_day" to table: "relay_host_days"
CREATE INDEX "relay_host_days_day" ON "relay_host_days" ("day");
-- Create index "relay_host_days_day_host" to table: "relay_host_days"
CREATE UNIQUE INDEX "relay_host_days_day_host" ON "relay_host_days" ("day", "host_id");
-- Create index "relay_host_days_host" to table: "relay_host_days"
CREATE INDEX "relay_host_days_host" ON "relay_host_days" ("host_id");
