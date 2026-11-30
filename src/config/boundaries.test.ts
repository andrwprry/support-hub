/**
 * Proves the layer boundaries in eslint.config.mjs actually fire.
 * Lints virtual files placed in each layer; nothing is written to disk.
 */
import { ESLint } from "eslint";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

let eslint: ESLint;
beforeAll(() => {
  eslint = new ESLint({ cwd: path.resolve(import.meta.dirname, "../..") });
});

async function restricted(file: string, code: string): Promise<boolean> {
  const [res] = await eslint.lintText(code, { filePath: path.resolve(import.meta.dirname, "../..", file) });
  return (res?.messages ?? []).some((m) => m.ruleId === "no-restricted-imports");
}

describe("layer boundaries", () => {
  it.each([
    ["src/ai/x.ts", `import { MockHelpDesk } from "@/connectors/mock";\nexport const x = MockHelpDesk;`, "ai importing a mock adapter"],
    ["src/ai/x.ts", `import { MockCrm } from "../connectors/mock/crm";\nexport const x = MockCrm;`, "ai importing an adapter by relative path"],
    ["src/ai/x.ts", `import type { HelpDeskWriter } from "@/connectors/helpdesk/types";\nexport type X = HelpDeskWriter;`, "ai importing a Writer"],
    ["src/guardrails/x.ts", `import type { KnowledgeBaseWriter } from "@/connectors/kb/types";\nexport type X = KnowledgeBaseWriter;`, "guardrails importing a Writer"],
    ["src/connectors/kb/x.ts", `import { createLlm } from "@/ai/llm";\nexport const x = createLlm;`, "connectors importing ai"],
    ["src/domain/x.ts", `import { openDb } from "@/db/client";\nexport const x = openDb;`, "domain importing db"],
    ["src/app/x/page.tsx", `import { MockCrm } from "@/connectors/mock";\nexport const x = MockCrm;`, "UI importing connectors"],
    ["src/ui/X.tsx", `import { createLlm } from "@/ai/llm";\nexport const x = createLlm;`, "UI importing ai"],
  ])("blocks %s (%s)", async (file, code) => {
    expect(await restricted(file, code)).toBe(true);
  });

  it.each([
    ["src/ai/x.ts", `import type { HelpDeskReader } from "@/connectors/helpdesk/types";\nexport type X = HelpDeskReader;`],
    ["src/actions/x.ts", `import type { HelpDeskWriter } from "@/connectors/helpdesk/types";\nexport type X = HelpDeskWriter;`],
    ["src/config/wiring.ts", `import { MockHelpDesk } from "@/connectors/mock";\nexport const x = MockHelpDesk;`],
    ["src/connectors/kb/x.ts", `import type { Article } from "@/domain";\nexport type X = Article;`],
  ])("allows %s", async (file, code) => {
    expect(await restricted(file, code)).toBe(false);
  });
});
