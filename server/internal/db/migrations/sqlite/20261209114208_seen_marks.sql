-- Create "seen_marks" table
CREATE TABLE `seen_marks` (`id` text NOT NULL, `created_at` datetime NOT NULL, `area` text NOT NULL, `seen_at` datetime NOT NULL, `team_id` text NOT NULL, `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `seen_marks_teams_seen_marks` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON DELETE CASCADE, CONSTRAINT `seen_marks_users_seen_marks` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE);
-- Create index "seenmark_user_id_team_id_area" to table: "seen_marks"
CREATE UNIQUE INDEX `seenmark_user_id_team_id_area` ON `seen_marks` (`user_id`, `team_id`, `area`);
