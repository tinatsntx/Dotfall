CREATE TABLE `round_activity` (
	`room_id` text NOT NULL,
	`rules_version` text NOT NULL,
	`starts` integer NOT NULL,
	`completions` integer NOT NULL,
	`tracking_since` integer NOT NULL,
	PRIMARY KEY(`room_id`, `rules_version`)
);
--> statement-breakpoint
CREATE TABLE `round_receipts` (
	`id_hash` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`rules_version` text NOT NULL,
	`seed` integer NOT NULL,
	`first_power` integer NOT NULL,
	`completed` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `round_receipts_expiry` ON `round_receipts` (`expires_at`);