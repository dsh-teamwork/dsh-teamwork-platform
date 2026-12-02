-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_users" table
CREATE TABLE `new_users` (`id` text NOT NULL, `created_at` datetime NOT NULL, `updated_at` datetime NOT NULL, `email` text NULL, `name` text NULL, `image` text NULL, `locale` text NULL, `handle` text NULL, PRIMARY KEY (`id`));
-- Copy rows from old table "users" to new temporary table "new_users"
INSERT INTO `new_users` (`id`, `created_at`, `updated_at`, `email`, `name`, `image`, `locale`) SELECT `id`, `created_at`, `updated_at`, `email`, `name`, `image`, `locale` FROM `users`;
-- Drop "users" table after copying rows
DROP TABLE `users`;
-- Rename temporary table "new_users" to "users"
ALTER TABLE `new_users` RENAME TO `users`;
-- Create index "users_email_key" to table: "users"
CREATE UNIQUE INDEX `users_email_key` ON `users` (`email`);
-- Create index "users_handle_key" to table: "users"
CREATE UNIQUE INDEX `users_handle_key` ON `users` (`handle`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
