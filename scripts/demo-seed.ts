/** Loads the demo history (gaps found by earlier, imagined investigations) into the database. Idempotent. */
import { seedDemoHistory } from "../src/services/demo";

const r = seedDemoHistory();
console.log(r.created ? `Demo history loaded: ${r.links} ticket links.` : "Demo history was already loaded.");
