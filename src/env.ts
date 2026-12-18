export const PACES = ["relaxed", "brisk", "demo"] as const;
export type Pace = (typeof PACES)[number];

const DEFAULT_MODEL = "openai/gpt-5-mini";
const DEFAULT_API_URL = "https://api.photon.codes";

export interface PhotonSettings {
  projectId: string;
  apiKey: string;
  apiUrl: string;
}

export interface GameSettings {
  world: string | undefined;
  traveler: string | undefined;
  pace: Pace;
  timeZone: string | undefined;
  model: string;
  postcardModel: string | undefined;
  openRouterApiKey: string | undefined;
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function railwaySetupHint(): string | undefined {
  if (!optional("RAILWAY_PROJECT_ID") || process.env.VERCEL || optional("VERCEL_OIDC_TOKEN")) return;
  if (optional("OPENROUTER_API_KEY") || optional("AI_GATEWAY_API_KEY")) return;
  return "Faraway needs a model key. Set OPENROUTER_API_KEY or AI_GATEWAY_API_KEY in Railway service variables, then redeploy.";
}

function required(name: string): string {
  const value = optional(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function photonSettings(): PhotonSettings {
  return {
    projectId: required("PHOTON_PROJECT_ID"),
    apiKey: required("PHOTON_API_KEY"),
    apiUrl: (optional("PHOTON_API_URL") ?? DEFAULT_API_URL).replace(/\/+$/, ""),
  };
}

export function webhookSecret(): string {
  return required("PHOTON_WEBHOOK_SECRET");
}

export function allowedHandles(): string[] {
  return (optional("PHOTON_ALLOWED_USERS") ?? "")
    .split(",")
    .map((handle) => handle.trim())
    .filter(Boolean);
}

function pace(): Pace {
  const value = optional("PACE");
  return PACES.find((candidate) => candidate === value) ?? "relaxed";
}

export function gameSettings(): GameSettings {
  return {
    world: optional("WORLD"),
    traveler: optional("TRAVELER"),
    pace: pace(),
    timeZone: optional("TIMEZONE"),
    model: optional("MODEL") ?? DEFAULT_MODEL,
    postcardModel: optional("POSTCARD_MODEL"),
    openRouterApiKey: optional("OPENROUTER_API_KEY"),
  };
}
