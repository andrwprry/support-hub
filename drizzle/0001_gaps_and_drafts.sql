-- Hand-edited: the generated copy step selected columns that did not exist yet in article_drafts.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_article_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`gap_id` text,
	`target_article_id` text,
	`draft` text NOT NULL,
	`status` text DEFAULT 'drafting' NOT NULL,
	`mode` text DEFAULT 'new' NOT NULL,
	`error` text,
	`receipt_external_id` text,
	`prompt_version` text NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_article_drafts`("id", "tenant_id", "gap_id", "target_article_id", "draft", "status", "prompt_version", "cost_usd", "created_at", "updated_at") SELECT "id", "tenant_id", "gap_id", "target_article_id", "draft", "status", "prompt_version", "cost_usd", "created_at", "updated_at" FROM `article_drafts`;--> statement-breakpoint
DROP TABLE `article_drafts`;--> statement-breakpoint
ALTER TABLE `__new_article_drafts` RENAME TO `article_drafts`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
ALTER TABLE `gap_links` ADD `origin` text DEFAULT 'investigation' NOT NULL;--> statement-breakpoint
ALTER TABLE `gap_links` ADD `candidate_title` text;--> statement-breakpoint
ALTER TABLE `gap_links` ADD `ticket_subject` text;--> statement-breakpoint
ALTER TABLE `gaps` ADD `related_article_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `gaps` ADD `status_changed_at` text;