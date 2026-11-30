/** Loads versioned prompt files from /prompts (never inline strings). */
import fs from "node:fs";
import path from "node:path";

const PROMPTS_DIR = path.resolve(process.cwd(), "prompts");

export function loadPrompt(name: string): string {
  return fs.readFileSync(path.join(PROMPTS_DIR, `${name}.md`), "utf8");
}

export function renderPrompt(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

export const INVESTIGATION_PROMPT_VERSION = "investigation/v1";
