/** Process-wide singletons for the server (survives Next.js dev reloads). */
import { createModel, createWiring, type Wiring } from "@/config/wiring";
import { createLlm } from "@/ai/llm";
import { openDb, type Db } from "@/db/client";
import { DbCallLog } from "@/log/db-calllog";

export interface Runtime {
  db: Db;
  wiring: Wiring;
  log: DbCallLog;
  llm: ReturnType<typeof createLlm>;
  simulated: boolean;
}

const g = globalThis as unknown as { __runtime?: Runtime };

export function runtime(): Runtime {
  if (!g.__runtime) {
    const db = openDb();
    const log = new DbCallLog(db);
    const model = createModel();
    g.__runtime = { db, wiring: createWiring(), log, llm: createLlm(model.create, log), simulated: model.simulated };
  }
  return g.__runtime;
}

/** For tests: use an explicit runtime. */
export function setRuntime(r: Runtime | undefined) {
  g.__runtime = r;
}
