-- Record the member-owned DSH origin; historical requests remain unattributed.
ALTER TABLE "usage_requests" ADD COLUMN "computer_id" character varying NOT NULL DEFAULT '', ADD COLUMN "computer_name" character varying NOT NULL DEFAULT '';
