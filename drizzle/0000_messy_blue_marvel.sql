CREATE TABLE `fees` (
	`province` text PRIMARY KEY NOT NULL,
	`home` integer NOT NULL,
	`pickup` integer NOT NULL,
	`return_fee` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `handovers` (
	`id` text PRIMARY KEY NOT NULL,
	`courier_id` text NOT NULL,
	`recorded_by` text NOT NULL,
	`office_id` text,
	`total` integer NOT NULL,
	`count` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`role` text DEFAULT 'merchant' NOT NULL,
	`office_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `offices` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`province` text NOT NULL,
	`town` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `shipment_events` (
	`id` text PRIMARY KEY NOT NULL,
	`shipment_id` text NOT NULL,
	`seq` integer NOT NULL,
	`status` text NOT NULL,
	`office_id` text,
	`actor_id` text NOT NULL,
	`reason` text,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `events_shipment` ON `shipment_events` (`shipment_id`,`seq`);--> statement-breakpoint
CREATE TABLE `shipments` (
	`id` text PRIMARY KEY NOT NULL,
	`tracking` text NOT NULL,
	`merchant_id` text NOT NULL,
	`recipient_name` text NOT NULL,
	`phone` text NOT NULL,
	`province` text NOT NULL,
	`town` text NOT NULL,
	`address` text NOT NULL,
	`description` text NOT NULL,
	`cod_amount` integer NOT NULL,
	`delivery_type` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'created' NOT NULL,
	`office_id` text,
	`dest_office_id` text,
	`courier_id` text,
	`failed_attempts` integer DEFAULT 0 NOT NULL,
	`collected_amount` integer,
	`collected_by` text,
	`delivered_at` text,
	`handover_id` text,
	`statement_id` text,
	`fee_amount` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shipments_tracking_unique` ON `shipments` (`tracking`);--> statement-breakpoint
CREATE INDEX `shipments_merchant` ON `shipments` (`merchant_id`);--> statement-breakpoint
CREATE INDEX `shipments_office` ON `shipments` (`office_id`);--> statement-breakpoint
CREATE INDEX `shipments_courier` ON `shipments` (`courier_id`);--> statement-breakpoint
CREATE INDEX `shipments_status` ON `shipments` (`status`);--> statement-breakpoint
CREATE TABLE `statements` (
	`id` text PRIMARY KEY NOT NULL,
	`merchant_id` text NOT NULL,
	`created_by` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`collected` integer NOT NULL,
	`fees` integer NOT NULL,
	`return_fees` integer NOT NULL,
	`net` integer NOT NULL,
	`count` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`paid_at` text
);
