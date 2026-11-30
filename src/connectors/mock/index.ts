import type { MockDataset } from "@/seed/types";
import type { Clock } from "../shared/clock";
import { MockCalls } from "./calls";
import { MockCrm } from "./crm";
import { MockHelpDesk } from "./helpdesk";
import { MockKnowledgeBase } from "./kb";

export { MockCalls, MockCrm, MockHelpDesk, MockKnowledgeBase };

export function createMockConnectors(ds: MockDataset, clock?: Clock) {
  return {
    helpDesk: new MockHelpDesk(ds, clock),
    knowledgeBase: new MockKnowledgeBase(ds, clock),
    crm: new MockCrm(ds, clock),
    calls: new MockCalls(ds, clock),
  };
}
