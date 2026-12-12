import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { Adapters, ModelAdapter } from "./router";

/**
 * Parsing and short coaching replies need little reasoning, and every route has a tight timeout.
 * Retries are off because the router's fallback is the retry.
 */
const MAX_TOKENS = 4000;
const userText = (input: unknown) => JSON.stringify(input);

function anthropic(apiKey: string): ModelAdapter {
  const client = new Anthropic({ apiKey, maxRetries: 0 });
  return {
    async generate({ model, instructions, input, output, signal }) {
      const res = await client.messages.create(
        {
          model,
          max_tokens: MAX_TOKENS,
          system: instructions,
          output_config: { effort: "low", format: zodOutputFormat(output) },
          messages: [{ role: "user", content: userText(input) }],
        },
        { signal },
      );
      // A refusal or a cut-off reply may not match the schema: let the router try the fallback.
      if (res.stop_reason !== "end_turn") throw new Error(`stop_reason ${res.stop_reason}`);
      const text = res.content.find((b) => b.type === "text");
      if (!text) throw new Error("no text in reply");
      return JSON.parse(text.text);
    },
  };
}

function openai(apiKey: string): ModelAdapter {
  const client = new OpenAI({ apiKey, maxRetries: 0 });
  return {
    async generate({ model, instructions, input, output, signal }) {
      const res = await client.responses.create(
        {
          model,
          instructions,
          input: userText(input),
          max_output_tokens: MAX_TOKENS,
          reasoning: { effort: "low" },
          text: { format: zodTextFormat(output, "result") },
        },
        { signal },
      );
      if (res.status !== "completed") throw new Error(`status ${res.status}`);
      return JSON.parse(res.output_text);
    },
  };
}

function google(apiKey: string): ModelAdapter {
  const client = new GoogleGenAI({ apiKey });
  return {
    async generate({ model, instructions, input, output, signal }) {
      const { $schema: _, ...schema } = z.toJSONSchema(output);
      const res = await client.models.generateContent({
        model,
        contents: userText(input),
        config: { systemInstruction: instructions, responseMimeType: "application/json", responseJsonSchema: schema, maxOutputTokens: MAX_TOKENS, abortSignal: signal },
      });
      if (!res.text) throw new Error("empty reply");
      return JSON.parse(res.text);
    },
  };
}

/** One adapter per provider whose API key is set. A missing key just removes that route. */
export function adaptersFromEnv(env: Record<string, string | undefined>): Adapters {
  return {
    ...(env.ANTHROPIC_API_KEY && { anthropic: anthropic(env.ANTHROPIC_API_KEY) }),
    ...(env.OPENAI_API_KEY && { openai: openai(env.OPENAI_API_KEY) }),
    ...(env.GEMINI_API_KEY && { google: google(env.GEMINI_API_KEY) }),
  };
}
