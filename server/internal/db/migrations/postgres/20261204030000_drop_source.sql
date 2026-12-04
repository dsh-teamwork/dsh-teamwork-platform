-- A version's and a proposal's actor and client replace their source (ADR 0090).
ALTER TABLE "knowledge_versions" DROP COLUMN "source";
ALTER TABLE "knowledge_proposals" DROP COLUMN "source";
