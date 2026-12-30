ALTER TABLE "knowledge_spaces" ADD COLUMN "notes_membership_id" character varying NULL;
CREATE UNIQUE INDEX "knowledgespace_team_id_notes_membership_id" ON "knowledge_spaces" ("team_id", "notes_membership_id");
