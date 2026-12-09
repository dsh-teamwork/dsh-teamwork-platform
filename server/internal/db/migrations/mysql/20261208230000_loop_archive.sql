ALTER TABLE loops ADD COLUMN archived_at datetime(6) NULL;
ALTER TABLE artifacts ADD COLUMN archived bool NOT NULL DEFAULT false;
ALTER TABLE knowledge_documents ADD COLUMN archived bool NOT NULL DEFAULT false;
CREATE TABLE object_cleanups (id varchar(32) NOT NULL, created_at datetime(6) NOT NULL, team_id varchar(32) NOT NULL, kind varchar(32) NOT NULL, digests json NOT NULL, PRIMARY KEY (id)) CHARSET utf8mb4 COLLATE utf8mb4_bin;
