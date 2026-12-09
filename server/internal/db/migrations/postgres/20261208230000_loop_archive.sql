ALTER TABLE loops ADD COLUMN archived_at timestamptz NULL;
ALTER TABLE artifacts ADD COLUMN archived boolean NOT NULL DEFAULT false;
ALTER TABLE knowledge_documents ADD COLUMN archived boolean NOT NULL DEFAULT false;
CREATE TABLE object_cleanups (id character varying NOT NULL, created_at timestamptz NOT NULL, team_id character varying NOT NULL, kind character varying NOT NULL, digests jsonb NOT NULL, PRIMARY KEY (id));
