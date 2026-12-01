-- Modify "team_configs" table
ALTER TABLE "team_configs" ADD COLUMN "model_id" character varying NULL;
-- Create index "teamconfig_team_id_model_id" to table: "team_configs"
CREATE UNIQUE INDEX "teamconfig_team_id_model_id" ON "team_configs" ("team_id", "model_id");
