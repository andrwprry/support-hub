import { describe, expect, it } from "vitest";
import { redactContactDetails } from "./redact";
import { keywordScore, rank } from "./search";

describe("redactContactDetails", () => {
  it("removes emails and phone numbers", () => {
    const out = redactContactDetails("Call Bea on +1 555 010 2233 or bea@beta.example.");
    expect(out).not.toMatch(/555|bea@/);
    expect(out).toContain("[email removed]");
    expect(out).toContain("[phone removed]");
  });

  it("leaves ordinary numbers like versions and dates alone", () => {
    expect(redactContactDetails("Upgrade to v2 on 2026-11-30, 180 days")).toBe("Upgrade to v2 on 2026-11-30, 180 days");
  });
});

describe("keyword search", () => {
  it("scores overlap and ignores stop words", () => {
    expect(keywordScore("the calendar sync", "Calendar sync stopped")).toBe(1);
    expect(keywordScore("the of and", "anything")).toBe(0);
  });

  it("ranks best matches first", () => {
    expect(rank(["sync calendar now", "calendar", "billing"], "calendar sync", (x) => x)).toEqual(["sync calendar now", "calendar"]);
  });
});
