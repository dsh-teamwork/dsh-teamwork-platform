-- Modify "users" table
ALTER TABLE `users` ADD COLUMN `handle` varchar(128) NULL, ADD UNIQUE INDEX `handle` (`handle`);
