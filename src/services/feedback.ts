/**
 * Specialist feedback: ratings, per-finding corrections, and the curated guidance list that is
 * added to future investigation prompts. Guidance is visible and removable (Settings).
 */
import { and, desc, eq } from "drizzle-orm";
import { DEV_TENANT_ID } from "@/config/app";
import { guidance, investigations, ratings } from "@/db/schema";
import { newId } from "@/log/calllog";
import { runtime } from "./runtime";

export interface RatingInput {
  investigationId: string;
  userId: string;
  helpful?: boolean;
  comment?: string;
  findingId?: string;
  correction?: string;
}

const clean = (s?: string) => s?.trim().slice(0, 2000) || null;

export function saveRating(i: RatingInput) {
  const { db } = runtime();
  const inv = db.select({ id: investigations.id, ticketId: investigations.ticketId })
    .from(investigations).where(and(eq(investigations.id, i.investigationId), eq(investigations.tenantId, DEV_TENANT_ID))).get();
  if (!inv) return null;
  const now = new Date().toISOString();
  const id = newId("rt");
  const correction = clean(i.correction);
  db.insert(ratings).values({
    id, tenantId: DEV_TENANT_ID, investigationId: i.investigationId, findingId: i.findingId ?? null,
    helpful: i.helpful ?? null, comment: clean(i.comment), correction, author: i.userId, createdAt: now,
  }).run();
  // A written correction becomes guidance for future investigations (removable in Settings).
  const text = correction ?? (i.helpful === false ? clean(i.comment) : null);
  if (text)
    db.insert(guidance).values({
      id: newId("gd"), tenantId: DEV_TENANT_ID, text: `${text} (from ${inv.ticketId}${i.findingId ? `, ${i.findingId}` : ""})`,
      sourceRatingId: id, active: true, createdBy: i.userId, createdAt: now,
    }).run();
  return id;
}

export function listGuidance() {
  const { db } = runtime();
  return db.select().from(guidance).where(eq(guidance.tenantId, DEV_TENANT_ID)).orderBy(desc(guidance.createdAt)).all();
}

export function setGuidanceActive(id: string, active: boolean) {
  const { db } = runtime();
  db.update(guidance).set({ active }).where(and(eq(guidance.id, id), eq(guidance.tenantId, DEV_TENANT_ID))).run();
}

/** Active guidance for prompts. Capped so it can't grow prompts (and cost) without limit. */
export function activeGuidanceTexts(limit = 20): string[] {
  const { db } = runtime();
  return db.select({ text: guidance.text }).from(guidance)
    .where(and(eq(guidance.tenantId, DEV_TENANT_ID), eq(guidance.active, true)))
    .orderBy(desc(guidance.createdAt)).limit(limit).all().map((g) => g.text);
}

export function ratingsFor(investigationId: string) {
  const { db } = runtime();
  return db.select().from(ratings).where(and(eq(ratings.investigationId, investigationId), eq(ratings.tenantId, DEV_TENANT_ID))).all();
}
