ALTER TABLE loops ADD COLUMN archived_at datetime NULL;
ALTER TABLE artifacts ADD COLUMN archived bool NOT NULL DEFAULT false;
ALTER TABLE knowledge_documents ADD COLUMN archived bool NOT NULL DEFAULT false;
CREATE TABLE object_cleanups (id text NOT NULL, created_at datetime NOT NULL, team_id text NOT NULL, kind text NOT NULL, digests json NOT NULL, PRIMARY KEY (id));
