import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { MemoryCallLog } from "@/log/calllog";
import { createLlm, type CreateMessage } from "./llm";

const fakeMessage = (over: Partial<Anthropic.Message> = {}): Anthropic.Message =>
  ({
    id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5",
    content: [{ type: "text", text: "ok", citations: null }], stop_reason: "end_turn", stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    ...over,
  }) as unknown as Anthropic.Message;

const ctx = { tenantId: "t", investigationId: "inv_1" };
const params = { messages: [{ role: "user" as const, content: "hi" }] };

describe("createLlm", () => {
  it("applies the step's model, max_tokens and effort from config", async () => {
    let sent: Anthropic.MessageCreateParamsNonStreaming | undefined;
    const create: CreateMessage = async (p) => ((sent = p), fakeMessage());
    await createLlm(create, new MemoryCallLog())({ ctx, step: "investigation", promptVersion: "investigation/v1", params });
    expect(sent).toMatchObject({ model: "claude-opus-5-5", max_tokens: 64000, output_config: { effort: "high" } });
  });

  it("records tokens and cost by the model that served the call", async () => {
    const log = new MemoryCallLog();
    await createLlm(async () => fakeMessage(), log)({ ctx, step: "investigation", promptVersion: "investigation/v1", params });
    expect(log.llm[0]).toMatchObject({ model: "claude-opus-5-5", inputTokens: 1000, outputTokens: 500, costUsd: 0.014, status: "ok", investigationId: "inv_1" });
  });

  it("records refusals distinctly", async () => {
    const log = new MemoryCallLog();
    await createLlm(async () => fakeMessage({ stop_reason: "refusal" }), log)({ ctx, step: "draft_check", promptVersion: "draft-check/v1", params });
    expect(log.llm[0]?.status).toBe("refusal");
  });

  it("records errors and rethrows", async () => {
    const log = new MemoryCallLog();
    const call = createLlm(async () => { throw new Error("boom"); }, log);
    await expect(call({ ctx, step: "investigation", promptVersion: "v1", params })).rejects.toThrow("boom");
    expect(log.llm[0]).toMatchObject({ status: "error", costUsd: 0 });
  });
});
