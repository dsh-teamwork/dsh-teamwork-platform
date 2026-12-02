-- Modify "plugin_grants" table
ALTER TABLE "plugin_grants" ADD COLUMN "client" character varying NOT NULL DEFAULT '';
