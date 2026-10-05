CREATE TABLE `play_clocks` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`room_id` text NOT NULL,
	`rules_version` text NOT NULL,
	`shots` text NOT NULL,
	`elapsed_ms` integer NOT NULL,
	`active_at` integer NOT NULL,
	`paused_at` integer NOT NULL,
	`resume_by` integer NOT NULL,
	`created_at` integer NOT NULL,
	`valid` integer NOT NULL,
	`finished` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `play_clocks_expiry` ON `play_clocks` (`created_at`);--> statement-breakpoint
CREATE TABLE `player_history` (
	`email` text NOT NULL,
	`run_id` text NOT NULL,
	`room_id` text NOT NULL,
	`rules_version` text NOT NULL,
	`score` integer NOT NULL,
	`stars` integer NOT NULL,
	`shots` integer NOT NULL,
	`ended_at` integer NOT NULL,
	`elapsed_ms` integer NOT NULL,
	`ranked` integer NOT NULL,
	PRIMARY KEY(`email`, `run_id`)
);
--> statement-breakpoint
CREATE INDEX `player_history_recent` ON `player_history` (`email`,`ended_at`);--> statement-breakpoint
CREATE TABLE `player_saves` (
	`email` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`revision` integer NOT NULL
);
