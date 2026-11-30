import { z } from "zod";
import { AuthoredBy, SourceId, Timestamp, Visibility } from "./common";

export const SourceKind = z.enum([
  "ticket",
  "ticket_message",
  "internal_note",
  "kb_article",
  "crm_record",
  "call_transcript",
  "app_config",
]);
export type SourceKind = z.infer<typeof SourceKind>;

/** A source as described by a connector, before the registry assigns an id. */
export const SourceRefInput = z.object({
  kind: SourceKind,
  connector: z.string().min(1).max(64),
  externalId: z.string().min(1).max(256),
  title: z.string().min(1).max(300),
  url: z.url().optional(),
  visibility: Visibility,
  authoredBy: AuthoredBy,
  retrievedAt: Timestamp,
});
export type SourceRefInput = z.infer<typeof SourceRefInput>;

/** A source registered in an investigation; the only thing the model may cite. */
export const SourceRef = SourceRefInput.extend({ id: SourceId });
export type SourceRef = z.infer<typeof SourceRef>;

/**
 * What every Reader method returns.
 * `text` is the exact rendering shown to the model; quotes are checked against it.
 * Each entry in `sources` has its own `text` so a quote can be matched to the source it cites.
 */
export interface ToolResult<T> {
  data: T;
  sources: { ref: SourceRefInput; text: string }[];
  text: string;
}
