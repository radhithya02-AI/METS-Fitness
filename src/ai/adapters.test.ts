import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { adaptersFromEnv } from "./adapters";

/** Provider replies shaped like each API's documented response, trimmed to what the SDKs read. */
const out = { answer: 4 };
const anthropicReply = (stop_reason = "end_turn") => ({
  id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason, stop_sequence: null,
  content: [{ type: "text", text: JSON.stringify(out) }], usage: { input_tokens: 10, output_tokens: 5 },
});
const openaiReply = (status = "completed") => ({
  id: "resp_1", object: "response", created_at: 0, model: "gpt-5-mini", status,
  output: [{ type: "message", id: "m1", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(out), annotations: [] }] }],
});
const geminiReply = (text: string | null = JSON.stringify(out)) => ({ candidates: [{ content: { role: "model", parts: text === null ? [] : [{ text }] }, finishReason: "STOP" }] });

let calls: { url: string; body: Record<string, unknown> }[] = [];
function serve(body: unknown) {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url instanceof Request ? url.url : url), body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }));
}
afterEach(() => vi.unstubAllGlobals());

const request = { instructions: "Add.", input: { text: "2+2" }, output: z.object({ answer: z.number().min(0) }), signal: new AbortController().signal };
const env = { ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "o", GEMINI_API_KEY: "g" };

describe("adaptersFromEnv", () => {
  it("creates adapters only for providers with a key", () => {
    expect(Object.keys(adaptersFromEnv({}))).toEqual([]);
    expect(Object.keys(adaptersFromEnv({ OPENAI_API_KEY: "o" }))).toEqual(["openai"]);
  });

  it("anthropic: structured output with low effort, parsed from the text block", async () => {
    serve(anthropicReply());
    expect(await adaptersFromEnv(env).anthropic!.generate({ ...request, model: "claude-haiku-5-5" })).toEqual(out);
    expect(calls[0]!.url).toContain("/v1/messages");
    expect(calls[0]!.body).toMatchObject({ model: "claude-haiku-5-5", system: "Add.", output_config: { effort: "low", format: { type: "json_schema" } } });
  });

  it("anthropic: a refusal or cut-off reply throws so the router falls back", async () => {
    serve(anthropicReply("refusal"));
    await expect(adaptersFromEnv(env).anthropic!.generate({ ...request, model: "claude-sonnet-5-5" })).rejects.toThrow("refusal");
  });

  it("openai: Responses API with a strict JSON schema", async () => {
    serve(openaiReply());
    expect(await adaptersFromEnv(env).openai!.generate({ ...request, model: "gpt-5-mini" })).toEqual(out);
    expect(calls[0]!.url).toContain("/responses");
    expect(calls[0]!.body).toMatchObject({ model: "gpt-5-mini", instructions: "Add.", reasoning: { effort: "low" }, text: { format: { type: "json_schema", strict: true } } });
  });

  it("openai: an incomplete response throws", async () => {
    serve(openaiReply("incomplete"));
    await expect(adaptersFromEnv(env).openai!.generate({ ...request, model: "gpt-5.5" })).rejects.toThrow("incomplete");
  });

  it("google: JSON response with the schema, and an empty reply throws", async () => {
    serve(geminiReply());
    expect(await adaptersFromEnv(env).google!.generate({ ...request, model: "gemini-3.1-flash-lite" })).toEqual(out);
    expect(calls[0]!.url).toContain("gemini-3.1-flash-lite:generateContent");
    expect(JSON.stringify(calls[0]!.body)).toContain('"responseMimeType":"application/json"');
    expect(JSON.stringify(calls[0]!.body)).not.toContain("$schema");
    serve(geminiReply(null));
    await expect(adaptersFromEnv(env).google!.generate({ ...request, model: "gemini-3.1-flash-lite" })).rejects.toThrow("empty");
  });
});
