import type { ApplicationCapabilities, Concept, ConfigItem, EnvironmentSummary, ToolResult } from "@/domain";
import type { AppScope } from "@/scope/scope";

/**
 * Read-only access to the customer's own application, as configured for one of their accounts.
 * There is deliberately no ApplicationWriter: configuration changes are out of scope.
 * Implemented by the config-driven adapter (REST or MCP transport) in Phase 3.
 */
export interface ApplicationReader {
  readonly connector: string;
  describe(): ApplicationCapabilities;
  getEnvironmentSummary(scope: AppScope): Promise<ToolResult<EnvironmentSummary>>;
  list(scope: AppScope, concept: Concept, filter?: { query?: string }): Promise<ToolResult<ConfigItem[]>>;
  get(scope: AppScope, concept: Concept, id: string): Promise<ToolResult<ConfigItem>>;
}
