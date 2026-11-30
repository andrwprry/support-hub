import { DEV_TENANT_ID } from "@/config/app";
import { parseDataset } from "../types";
import { accounts } from "./accounts";
import { articles } from "./articles";
import { calls } from "./calls";
import { tickets } from "./tickets";

/** The Acme Field Ops demo world. Validated on load. */
export const acmeDataset = parseDataset({ tenantId: DEV_TENANT_ID, accounts, articles, tickets, calls });
export * as acmeScenarios from "./scenarios";
