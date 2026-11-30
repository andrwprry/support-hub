/**
 * Normalized records returned by connectors. Validated at the connector boundary so a
 * misbehaving adapter (mock or real) fails loudly instead of feeding bad data to the AI.
 */
import { z } from "zod";
import { AuthoredBy, Timestamp, Visibility, list } from "./common";

export const Person = z.object({ name: z.string().max(200), email: z.email().optional() });

export const TicketMessage = z.object({
  id: z.string().max(128),
  author: Person.extend({ kind: AuthoredBy }),
  visibility: z.enum(["public", "internal"]),
  body: z.string().max(20000),
  createdAt: Timestamp,
});
export type TicketMessage = z.infer<typeof TicketMessage>;

export const TicketStatus = z.enum(["open", "pending", "resolved", "closed"]);

export const Ticket = z.object({
  id: z.string().max(128),
  subject: z.string().max(300),
  status: TicketStatus,
  priority: z.enum(["low", "normal", "high", "urgent"]),
  requester: Person,
  companyId: z.string().max(128).nullable(),
  tags: list(z.string().max(64), 30),
  productArea: z.string().max(80).optional(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
  messages: list(TicketMessage, 200),
});
export type Ticket = z.infer<typeof Ticket>;

export const TicketSummary = z.object({
  id: z.string().max(128),
  subject: z.string().max(300),
  status: TicketStatus,
  productArea: z.string().max(80).optional(),
  tags: list(z.string().max(64), 30),
  resolutionExcerpt: z.string().max(1500).optional(),
  updatedAt: Timestamp,
});
export type TicketSummary = z.infer<typeof TicketSummary>;

export const ArticleSummary = z.object({
  id: z.string().max(128),
  title: z.string().max(300),
  url: z.url(),
  visibility: Visibility,
  productArea: z.string().max(80).optional(),
  updatedAt: Timestamp,
});
export type ArticleSummary = z.infer<typeof ArticleSummary>;

export const Article = ArticleSummary.extend({ body: z.string().max(50000) });
export type Article = z.infer<typeof Article>;

export const Company = z.object({
  id: z.string().max(128),
  name: z.string().max(200),
  domain: z.string().max(200),
  /** The company's account id in the customer's own application, if known (Application Intelligence). */
  appAccountId: z.string().max(128).nullable(),
});
export type Company = z.infer<typeof Company>;

export const Deal = z.object({
  id: z.string().max(128),
  name: z.string().max(200),
  stage: z.string().max(80),
  amount: z.number().nonnegative(),
  currency: z.string().length(3),
  closeDate: z.iso.date().optional(),
});
export type Deal = z.infer<typeof Deal>;

export const Account = z.object({
  company: Company,
  owner: z.object({ name: z.string().max(200), role: z.string().max(80) }).nullable(),
  lifecycle: z.string().max(80),
  plan: z.string().max(80),
  health: z.enum(["healthy", "at_risk", "onboarding", "unknown"]),
  renewalDate: z.iso.date().optional(),
  contacts: list(Person.extend({ title: z.string().max(120).optional() }), 50),
  deals: list(Deal, 50),
  notes: list(z.object({ id: z.string().max(128), author: z.string().max(200), body: z.string().max(5000), createdAt: Timestamp }), 100),
});
export type Account = z.infer<typeof Account>;

export const CallSummary = z.object({
  id: z.string().max(128),
  companyId: z.string().max(128),
  title: z.string().max(300),
  date: Timestamp,
  participants: list(z.object({ name: z.string().max(200), side: z.enum(["customer", "staff"]) }), 30),
  summary: z.string().max(5000),
  actionItems: list(z.string().max(500), 30),
});
export type CallSummary = z.infer<typeof CallSummary>;

export const TranscriptHit = z.object({
  callId: z.string().max(128),
  callTitle: z.string().max(300),
  date: Timestamp,
  speaker: z.string().max(200),
  speakerSide: z.enum(["customer", "staff"]),
  quote: z.string().max(2000),
  line: z.number().int().nonnegative(),
});
export type TranscriptHit = z.infer<typeof TranscriptHit>;
