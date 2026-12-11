-- Modify "relay_hosts" table
ALTER TABLE "relay_hosts" ADD COLUMN "teams" jsonb NULL;
