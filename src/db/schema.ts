/**
 * Every table carries tenant_id (single tenant in the prototype; avoids a migration later).
 * Timestamps are ISO-8601 text. JSON columns are validated with Zod at the service boundary.
 * Call-log tables hold metadata only, never content (Stage 2 §6.5, §7).
 */
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const tenant = () => text("tenant_id").notNull();
const ts = (name: string) => text(name);

export const investigations = sqliteTable(
  "investigations",
  {
    id: text("id").primaryKey(),
    tenantId: tenant(),
    ticketId: text("ticket_id").notNull(),
    accountId: text("account_id"),
    status: text("status", { enum: ["running", "completed", "failed"] }).notNull(),
    extraContext: text("extra_context"),
    result: text("result", { mode: "json" }),
    outcome: text("outcome"),
    confidence: text("confidence"),
    promptVersion: text("prompt_version").notNull(),
    startedAt: ts("started_at").notNull(),
    completedAt: ts("completed_at"),
    firstActionAt: ts("first_action_at"),
    firstAction: text("first_action", { enum: ["copied_draft", "posted_note", "escalated", "dismissed"] }),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costUsd: real("cost_usd").notNull().default(0),
    createdBy: text("created_by").notNull(),
  },
  (t) => [index("investigations_tenant_ticket").on(t.tenantId, t.ticketId)],
);

export const ratings = sqliteTable("ratings", {
  id: text("id").primaryKey(),
  tenantId: tenant(),
  investigationId: text("investigation_id").notNull(),
  findingId: text("finding_id"),
  helpful: integer("helpful", { mode: "boolean" }),
  comment: text("comment"),
  correction: text("correction"),
  author: text("author").notNull(),
  createdAt: ts("created_at").notNull(),
});

/** Curated guidance derived from ratings; only active rows are added to prompts. */
export const guidance = sqliteTable("guidance", {
  id: text("id").primaryKey(),
  tenantId: tenant(),
  text: text("text").notNull(),
  sourceRatingId: text("source_rating_id"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdBy: text("created_by").notNull(),
  createdAt: ts("created_at").notNull(),
});

export const gaps = sqliteTable("gaps", {
  id: text("id").primaryKey(),
  tenantId: tenant(),
  type: text("type", { enum: ["missing", "outdated", "unclear", "contradictory", "product_gap"] }).notNull(),
  title: text("title").notNull(),
  notes: text("notes").notNull().default(""),
  productArea: text("product_area"),
  severity: text("severity", { enum: ["low", "medium", "high"] }).notNull(),
  status: text("status", { enum: ["open", "addressed", "dismissed"] }).notNull().default("open"),
  relatedArticleIds: text("related_article_ids", { mode: "json" }).$type<string[]>().notNull().default([]),
  mergedInto: text("merged_into"),
  statusChangedAt: ts("status_changed_at"),
  createdAt: ts("created_at").notNull(),
  lastSeenAt: ts("last_seen_at").notNull(),
});

/** One row per investigation that hit a gap; counts and distinct accounts are derived from this. */
export const gapLinks = sqliteTable(
  "gap_links",
  {
    id: text("id").primaryKey(),
    tenantId: tenant(),
    gapId: text("gap_id").notNull(),
    investigationId: text("investigation_id"),
    ticketId: text("ticket_id").notNull(),
    accountId: text("account_id"),
    /** investigation: found by an investigation; history: demo history seeded from the scenario manifest; manual: added by a person. */
    origin: text("origin", { enum: ["investigation", "history", "manual"] }).notNull().default("investigation"),
    candidateTitle: text("candidate_title"),
    ticketSubject: text("ticket_subject"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("gap_links_gap").on(t.gapId)],
);

export const articleDrafts = sqliteTable("article_drafts", {
  id: text("id").primaryKey(),
  tenantId: tenant(),
  gapId: text("gap_id"),
  targetArticleId: text("target_article_id"),
  draft: text("draft", { mode: "json" }).notNull(),
  status: text("status", { enum: ["drafting", "failed", "draft", "approved", "published"] }).notNull().default("drafting"),
  mode: text("mode", { enum: ["new", "edit"] }).notNull().default("new"),
  error: text("error"),
  receiptExternalId: text("receipt_external_id"),
  promptVersion: text("prompt_version").notNull(),
  costUsd: real("cost_usd").notNull().default(0),
  createdAt: ts("created_at").notNull(),
  updatedAt: ts("updated_at").notNull(),
});

export const llmCalls = sqliteTable(
  "llm_calls",
  {
    id: text("id").primaryKey(),
    tenantId: tenant(),
    investigationId: text("investigation_id"),
    draftId: text("draft_id"),
    step: text("step").notNull(),
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    cacheReadTokens: integer("cache_read_tokens").notNull(),
    cacheWriteTokens: integer("cache_write_tokens").notNull(),
    costUsd: real("cost_usd"),
    startedAt: ts("started_at").notNull(),
    durationMs: integer("duration_ms").notNull(),
    status: text("status", { enum: ["ok", "error", "refusal"] }).notNull(),
    stopReason: text("stop_reason"),
  },
  (t) => [index("llm_calls_investigation").on(t.investigationId)],
);

export const toolCalls = sqliteTable(
  "tool_calls",
  {
    id: text("id").primaryKey(),
    tenantId: tenant(),
    investigationId: text("investigation_id"),
    draftId: text("draft_id"),
    tool: text("tool").notNull(),
    connector: text("connector").notNull(),
    query: text("query"),
    resourceIds: text("resource_ids", { mode: "json" }).$type<string[]>().notNull(),
    resultCount: integer("result_count").notNull(),
    calledAt: ts("called_at").notNull(),
    durationMs: integer("duration_ms").notNull(),
    status: text("status", { enum: ["ok", "error"] }).notNull(),
    errorKind: text("error_kind"),
    redactions: integer("redactions").notNull().default(0),
  },
  (t) => [index("tool_calls_investigation").on(t.investigationId)],
);

/** Server-side previews for confirmed writes (Stage 2 §6.2). Content lives here, not in the request. */
export const actionPreviews = sqliteTable("action_previews", {
  id: text("id").primaryKey(),
  tenantId: tenant(),
  userId: text("user_id").notNull(),
  kind: text("kind", { enum: ["post_private_note", "create_kb_draft", "update_kb_draft"] }).notNull(),
  destination: text("destination").notNull(),
  content: text("content", { mode: "json" }).notNull(),
  contentHash: text("content_hash").notNull(),
  investigationId: text("investigation_id"),
  draftId: text("draft_id"),
  createdAt: ts("created_at").notNull(),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
});

export const actionLog = sqliteTable("action_log", {
  id: text("id").primaryKey(),
  tenantId: tenant(),
  userId: text("user_id").notNull(),
  previewId: text("preview_id").notNull(),
  kind: text("kind").notNull(),
  destination: text("destination").notNull(),
  contentHash: text("content_hash").notNull(),
  committedAt: ts("committed_at").notNull(),
  receiptExternalId: text("receipt_external_id"),
  status: text("status", { enum: ["committed", "failed"] }).notNull(),
});
