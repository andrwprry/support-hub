import { z } from "zod";

/** ISO-8601 timestamp with offset or Z. */
export const Timestamp = z.iso.datetime({ offset: true });
export type Timestamp = z.infer<typeof Timestamp>;

/** Registry source id assigned per investigation: S1, S2, ... */
export const SourceId = z.string().regex(/^S\d{1,4}$/);
/** Finding / claim id assigned by the model: F1, F2, ... (C1.. for article claims) */
export const FindingId = z.string().regex(/^F\d{1,4}$/);
export const ClaimId = z.string().regex(/^C\d{1,4}$/);

export const EvidenceType = z.enum(["retrieved", "inferred"]);
export type EvidenceType = z.infer<typeof EvidenceType>;

export const Visibility = z.enum(["shareable", "internal"]);
export type Visibility = z.infer<typeof Visibility>;

export const AuthoredBy = z.enum(["customer", "staff", "system"]);
export type AuthoredBy = z.infer<typeof AuthoredBy>;

/** Bounded list helper: every array that can hold model or connector output has a cap. */
export const list = <T extends z.ZodType>(item: T, max: number) => z.array(item).max(max);

export type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };
export const JsonValue: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(JsonValue), z.record(z.string(), JsonValue)]),
);
