-- Create "loops" table
CREATE TABLE `loops` (`id` text NOT NULL, `created_at` datetime NOT NULL, `updated_at` datetime NOT NULL, `team_id` text NOT NULL, `owner_id` text NOT NULL, `kind` text NOT NULL, `title` text NOT NULL, `audience` text NOT NULL, `state` text NOT NULL DEFAULT ('pending'), `subject_type` text NOT NULL DEFAULT ('none'), `subject_id` text NOT NULL DEFAULT (''), `closed_at` datetime NULL, `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Create index "loop_team_id_state_updated_at" to table: "loops"
CREATE INDEX `loop_team_id_state_updated_at` ON `loops` (`team_id`, `state`, `updated_at`);
-- Create index "loop_owner_id_state" to table: "loops"
CREATE INDEX `loop_owner_id_state` ON `loops` (`owner_id`, `state`);
-- Create "loop_events" table
CREATE TABLE `loop_events` (`id` text NOT NULL, `created_at` datetime NOT NULL, `loop_id` text NOT NULL, `team_id` text NOT NULL, `user_id` text NOT NULL, `type` text NOT NULL, `body` text NOT NULL, `to_user_id` text NOT NULL DEFAULT (''), `refs` json NULL, `actor` text NOT NULL DEFAULT ('person'), `client` text NOT NULL DEFAULT ('console'), `computer` text NOT NULL DEFAULT (''), `session_id` text NOT NULL DEFAULT (''), PRIMARY KEY (`id`));
-- Create index "loopevent_loop_id_created_at" to table: "loop_events"
CREATE INDEX `loopevent_loop_id_created_at` ON `loop_events` (`loop_id`, `created_at`);
-- Create index "loopevent_team_id" to table: "loop_events"
CREATE INDEX `loopevent_team_id` ON `loop_events` (`team_id`);
-- Create "loop_participants" table
CREATE TABLE `loop_participants` (`id` text NOT NULL, `created_at` datetime NOT NULL, `updated_at` datetime NOT NULL, `loop_id` text NOT NULL, `team_id` text NOT NULL, `user_id` text NOT NULL, `role` text NOT NULL, `state` text NOT NULL DEFAULT ('pending'), PRIMARY KEY (`id`));
-- Create index "loopparticipant_loop_id_user_id" to table: "loop_participants"
CREATE UNIQUE INDEX `loopparticipant_loop_id_user_id` ON `loop_participants` (`loop_id`, `user_id`);
-- Create index "loopparticipant_user_id_state" to table: "loop_participants"
CREATE INDEX `loopparticipant_user_id_state` ON `loop_participants` (`user_id`, `state`);
