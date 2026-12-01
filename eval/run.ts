/** npm run eval [-- --only case-id,case-id]   Writes eval/reports/latest.md and a timestamped copy. */
import fs from "node:fs";
import path from "node:path";
import { createScriptedModel } from "../src/ai/scripted/model";
import { scriptLibrary } from "../src/ai/scripted/scripts";
import { createModel } from "../src/config/wiring";
import { cases } from "./cases";
import { runEval, toMarkdown } from "./harness";

const provider = (process.env.LLM_PROVIDER ?? "mock") as "mock" | "anthropic";
const onlyArg = process.argv.indexOf("--only");
const only = onlyArg > 0 ? process.argv[onlyArg + 1]?.split(",") : undefined;

const summary = await runEval({
  cases, provider, only,
  modelFor: (c) => (provider === "mock" ? createScriptedModel(scriptLibrary, { variant: c.variant }) : createModel().create),
});

const md = toMarkdown(summary);
const dir = path.resolve("eval/reports");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "latest.md"), md);
fs.writeFileSync(path.join(dir, `${summary.ranAt.replace(/[:.]/g, "-")}-${provider}.md`), md);
console.log(md);
process.exitCode = summary.totals.failed + summary.totals.errors > 0 ? 1 : 0;
