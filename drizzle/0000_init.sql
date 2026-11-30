CREATE TABLE `action_log` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`user_id` text NOT NULL,
	`preview_id` text NOT NULL,
	`kind` text NOT NULL,
	`destination` text NOT NULL,
	`content_hash` text NOT NULL,
	`committed_at` text NOT NULL,
	`receipt_external_id` text,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `action_previews` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`destination` text NOT NULL,
	`content` text NOT NULL,
	`content_hash` text NOT NULL,
	`investigation_id` text,
	`draft_id` text,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text
);
--> statement-breakpoint
CREATE TABLE `article_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`gap_id` text,
	`target_article_id` text,
	`draft` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`prompt_version` text NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `gap_links` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`gap_id` text NOT NULL,
	`investigation_id` text,
	`ticket_id` text NOT NULL,
	`account_id` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `gap_links_gap` ON `gap_links` (`gap_id`);--> statement-breakpoint
CREATE TABLE `gaps` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`product_area` text,
	`severity` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`merged_into` text,
	`created_at` text NOT NULL,
	`last_seen_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `guidance` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`text` text NOT NULL,
	`source_rating_id` text,
	`active` integer DEFAULT true NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `investigations` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`ticket_id` text NOT NULL,
	`account_id` text,
	`status` text NOT NULL,
	`extra_context` text,
	`result` text,
	`outcome` text,
	`confidence` text,
	`prompt_version` text NOT NULL,
	`started_at` text NOT NULL,
	`completed_at` text,
	`first_action_at` text,
	`first_action` text,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `investigations_tenant_ticket` ON `investigations` (`tenant_id`,`ticket_id`);--> statement-breakpoint
CREATE TABLE `llm_calls` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`investigation_id` text,
	`draft_id` text,
	`step` text NOT NULL,
	`model` text NOT NULL,
	`prompt_version` text NOT NULL,
	`input_tokens` integer NOT NULL,
	`output_tokens` integer NOT NULL,
	`cache_read_tokens` integer NOT NULL,
	`cache_write_tokens` integer NOT NULL,
	`cost_usd` real,
	`started_at` text NOT NULL,
	`duration_ms` integer NOT NULL,
	`status` text NOT NULL,
	`stop_reason` text
);
--> statement-breakpoint
CREATE INDEX `llm_calls_investigation` ON `llm_calls` (`investigation_id`);--> statement-breakpoint
CREATE TABLE `ratings` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`investigation_id` text NOT NULL,
	`finding_id` text,
	`helpful` integer,
	`comment` text,
	`correction` text,
	`author` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tool_calls` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`investigation_id` text,
	`draft_id` text,
	`tool` text NOT NULL,
	`connector` text NOT NULL,
	`query` text,
	`resource_ids` text NOT NULL,
	`result_count` integer NOT NULL,
	`called_at` text NOT NULL,
	`duration_ms` integer NOT NULL,
	`status` text NOT NULL,
	`error_kind` text,
	`redactions` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tool_calls_investigation` ON `tool_calls` (`investigation_id`);