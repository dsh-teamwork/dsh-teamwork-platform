-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "new_plugin_grants" table
CREATE TABLE `new_plugin_grants` (`id` text NOT NULL, `created_at` datetime NOT NULL, `via` text NOT NULL, `client` text NOT NULL DEFAULT (''), `used_at` datetime NOT NULL, `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `plugin_grants_users_plugin_grants` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE);
-- Copy rows from old table "plugin_grants" to new temporary table "new_plugin_grants"
INSERT INTO `new_plugin_grants` (`id`, `created_at`, `via`, `used_at`, `user_id`) SELECT `id`, `created_at`, `via`, `used_at`, `user_id` FROM `plugin_grants`;
-- Drop "plugin_grants" table after copying rows
DROP TABLE `plugin_grants`;
-- Rename temporary table "new_plugin_grants" to "plugin_grants"
ALTER TABLE `new_plugin_grants` RENAME TO `plugin_grants`;
-- Create index "plugingrant_user_id" to table: "plugin_grants"
CREATE INDEX `plugingrant_user_id` ON `plugin_grants` (`user_id`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
