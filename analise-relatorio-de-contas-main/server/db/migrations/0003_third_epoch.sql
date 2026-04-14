ALTER TABLE `report_analyses` ADD `slug` text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE `report_analyses` SET `slug` = `id` WHERE `slug` = '';--> statement-breakpoint
CREATE UNIQUE INDEX `report_analyses_slug_unique` ON `report_analyses` (`slug`);