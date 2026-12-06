-- Record the member-owned DSH origin; historical requests remain unattributed.
ALTER TABLE `usage_requests` ADD COLUMN `computer_id` text NOT NULL DEFAULT "";
ALTER TABLE `usage_requests` ADD COLUMN `computer_name` text NOT NULL DEFAULT "";
