import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateImage, generateText, Output, type LanguageModel } from "ai";
import type { z } from "zod";
import { gameSettings } from "../env.ts";

function languageModel(): LanguageModel {
  const { model, openRouterApiKey } = gameSettings();
  if (openRouterApiKey) return createOpenRouter({ apiKey: openRouterApiKey })(model);
  if (!process.env.VERCEL && !process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
    throw new Error("Set AI_GATEWAY_API_KEY or OPENROUTER_API_KEY: only deployments on Vercel sign in to AI Gateway by themselves.");
  }
  return model;
}

const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u2060\uFEFF\uFFFC\uFFFD]/g;

function tidy(value: unknown): unknown {
  if (typeof value === "string") return value.replace(INVISIBLE, "").trim();
  if (Array.isArray(value)) return value.map(tidy);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, tidy(item)]));
  return value;
}

export async function think<T>(schema: z.ZodType<T>, instructions: string, prompt: string): Promise<T> {
  const { output } = await generateText({
    model: languageModel(),
    instructions,
    prompt,
    output: Output.object({ schema }),
    providerOptions: { openai: { reasoningEffort: "low" } },
  });
  return schema.parse(tidy(output));
}

export interface Picture {
  bytes: Uint8Array;
  mediaType: string;
}

export async function paint(scene: string): Promise<Picture | undefined> {
  const { postcardModel } = gameSettings();
  if (!postcardModel) return undefined;
  const { image } = await generateImage({
    model: postcardModel,
    prompt: `A landscape travel postcard illustration with no text or lettering. ${scene}`,
  });
  return { bytes: image.uint8Array, mediaType: image.mediaType };
}
