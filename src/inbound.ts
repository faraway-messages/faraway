import { verifyWebhook, WebhookVerificationError, type Message } from "@photon-ai/api";

export type InboundKind = "text" | "picture" | "voice";

export interface Inbound {
  messageId: string;
  spaceId: string;
  agentId: string;
  handle: string;
  kind: InboundKind;
  text: string;
  receivedAt: string;
}

export type WebhookResult =
  | { status: "rejected" }
  | { status: "ignored" }
  | { status: "accepted"; inbound: Inbound };

interface WebhookEvent {
  type?: unknown;
  data?: { object?: unknown };
}

export function readWebhook(
  rawBody: string,
  headers: Headers,
  secret: string,
  allowed: readonly string[],
): WebhookResult {
  try {
    verifyWebhook(rawBody, headers, { secret });
  } catch (error) {
    if (error instanceof WebhookVerificationError) return { status: "rejected" };
    throw error;
  }
  const event = JSON.parse(rawBody) as WebhookEvent;
  if (event.type !== "message.received") return { status: "ignored" };
  const inbound = toInbound(event.data?.object as Message | undefined);
  if (!inbound || !isAllowed(inbound.handle, allowed)) return { status: "ignored" };
  return { status: "accepted", inbound };
}

function toInbound(message: Message | undefined): Inbound | undefined {
  if (message?.platform !== "imessage" || message.status !== "received") return undefined;
  const { sentBy, receivedBy, space } = message;
  if (sentBy.platform !== "imessage" || receivedBy?.platform !== "imessage" || space.platform !== "imessage") {
    return undefined;
  }
  if (sentBy.kind !== "human" || receivedBy.kind !== "agent" || sentBy.id === receivedBy.id) return undefined;
  if (space.participantIds.length !== 2) return undefined;

  const base = {
    messageId: message.id,
    spaceId: space.id,
    agentId: receivedBy.id,
    handle: sentBy.handle,
    receivedAt: message.timestamps.receivedAt,
  };
  const { content } = message;
  switch (content.type) {
    case "text":
      return content.text.trim() ? { ...base, kind: "text", text: content.text.trim() } : undefined;
    case "attachment":
      return { ...base, kind: "picture", text: "" };
    case "voice":
      return { ...base, kind: "voice", text: "" };
    default:
      return undefined;
  }
}

function normalizeHandle(handle: string): string {
  const trimmed = handle.trim().toLowerCase();
  return trimmed.includes("@") ? trimmed : trimmed.replace(/[^\d+]/g, "");
}

export function isAllowed(handle: string, allowed: readonly string[]): boolean {
  if (allowed.length === 0) return true;
  const candidate = normalizeHandle(handle);
  return allowed.some((entry) => normalizeHandle(entry) === candidate);
}
