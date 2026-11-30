import { z } from "zod";
import { JsonValue, list } from "./common";

/** Normalized configuration concepts. Applications declare which they support. */
export const Concept = z.enum([
  "feature",
  "setting",
  "workflow",
  "integration",
  "role",
  "user_permission",
  "custom_field",
  "change_history",
]);
export type Concept = z.infer<typeof Concept>;

export const ConceptCapability = z.object({ list: z.boolean(), get: z.boolean(), nativeName: z.string().max(80) });

export const ApplicationCapabilities = z.object({
  applicationName: z.string().max(120),
  transport: z.enum(["rest", "mcp", "mock"]),
  concepts: z.partialRecord(Concept, ConceptCapability),
});
export type ApplicationCapabilities = z.infer<typeof ApplicationCapabilities>;

export const ConfigStatus = z.enum(["enabled", "disabled", "error", "deprecated", "unknown"]);

export const ConfigItem = z.object({
  concept: Concept,
  id: z.string().max(256),
  name: z.string().max(300),
  nativeType: z.string().max(80),
  status: ConfigStatus.optional(),
  attributes: z.record(z.string(), JsonValue),
  related: list(z.object({ concept: Concept, id: z.string().max(256) }), 50).optional(),
  updatedAt: z.iso.datetime({ offset: true }).optional(),
});
export type ConfigItem = z.infer<typeof ConfigItem>;

export const EnvironmentSummary = z.object({
  accountRef: z.string().max(256),
  accountName: z.string().max(300),
  plan: z.string().max(80).optional(),
  counts: z.partialRecord(Concept, z.number().int().nonnegative()),
});
export type EnvironmentSummary = z.infer<typeof EnvironmentSummary>;

export const ConfigurationStatus = z.enum(["not_connected", "account_unresolved", "connected", "partial", "error"]);
export type ConfigurationStatus = z.infer<typeof ConfigurationStatus>;
