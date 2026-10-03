CREATE TABLE `room_scores` (
	`email` text NOT NULL,
	`room_id` text NOT NULL,
	`rules_version` text NOT NULL,
	`display_name` text NOT NULL,
	`score` integer NOT NULL,
	`shots_left` integer NOT NULL,
	`achieved_at` integer NOT NULL,
	`shot_record` text NOT NULL,
	PRIMARY KEY(`email`, `room_id`, `rules_version`)
);
--> statement-breakpoint
CREATE INDEX `room_rank` ON `room_scores` (`room_id`,`rules_version`,`score`,`shots_left`,`achieved_at`);