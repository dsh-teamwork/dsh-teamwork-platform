UPDATE seen_marks SET area = 'artifactShares' WHERE area = 'artifacts';
INSERT INTO seen_marks (id, created_at, area, seen_at, team_id, user_id)
SELECT 'e:' || id, created_at, 'knowledgeEdits', seen_at, team_id, user_id FROM seen_marks WHERE area = 'knowledge';
UPDATE seen_marks SET area = 'knowledgeMentions' WHERE area = 'knowledge';
-- Create "knowledge_mentions" table
CREATE TABLE "knowledge_mentions" ("id" character varying NOT NULL, "created_at" timestamptz NOT NULL, "document_id" character varying NOT NULL, "user_id" character varying NOT NULL, PRIMARY KEY ("id"), CONSTRAINT "knowledge_mentions_knowledge_documents_document" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents" ("id") ON UPDATE NO ACTION ON DELETE CASCADE, CONSTRAINT "knowledge_mentions_users_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE);
-- Create index "knowledgemention_document_id_user_id" to table: "knowledge_mentions"
CREATE UNIQUE INDEX "knowledgemention_document_id_user_id" ON "knowledge_mentions" ("document_id", "user_id");
-- Create index "knowledgemention_user_id_created_at" to table: "knowledge_mentions"
CREATE INDEX "knowledgemention_user_id_created_at" ON "knowledge_mentions" ("user_id", "created_at");
