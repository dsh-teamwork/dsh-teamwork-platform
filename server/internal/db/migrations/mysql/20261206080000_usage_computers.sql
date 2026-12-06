-- Record the member-owned DSH origin; historical requests remain unattributed.
ALTER TABLE `usage_requests` ADD COLUMN `computer_id` varchar(80) NOT NULL DEFAULT "", ADD COLUMN `computer_name` varchar(400) NOT NULL DEFAULT "";
