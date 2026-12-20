CREATE TABLE `players` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`best` integer DEFAULT 0 NOT NULL,
	`achieved` integer DEFAULT 0 NOT NULL
);

CREATE INDEX `high_scores` ON `players` (`best` DESC,`achieved`,`id`);
CREATE TABLE `tickets` (
	`key` text PRIMARY KEY NOT NULL,
	`player` text NOT NULL,
	`seed` integer NOT NULL,
	`issued` integer NOT NULL
);

CREATE INDEX `expiry` ON `tickets` (`issued`);
