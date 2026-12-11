import { ApiError, Photon, type SendContent } from "@photon-ai/api";
import { photonSettings } from "./env.ts";

const PHOTON_VERSION = "2026-07-01";

export interface Conversation {
  spaceId: string;
  agentId: string;
}

let cached: { apiKey: string; apiUrl: string; photon: Photon } | undefined;

function connect(): { photon: Photon; projectId: string } {
  const { projectId, apiKey, apiUrl } = photonSettings();
  if (cached?.apiKey !== apiKey || cached.apiUrl !== apiUrl) {
    cached = {
      apiKey,
      apiUrl,
      photon: new Photon({
        baseUrl: apiUrl,
        userAgent: "faraway",
        headers: { Authorization: `Bearer ${apiKey}`, "Photon-Version": PHOTON_VERSION },
      }),
    };
  }
  return { photon: cached.photon, projectId };
}

function alreadySent(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 422) return false;
  const body = error.body as { code?: unknown } | undefined;
  return body?.code === "IDEMPOTENCY_KEY_REUSED";
}

async function send(to: Conversation, content: SendContent, idempotencyKey: string): Promise<void> {
  const { photon, projectId } = connect();
  try {
    await photon.projects.sendMessage({
      path: { id: projectId },
      headers: { idempotencyKey },
      body: { spaceId: to.spaceId, senderId: to.agentId, content },
    });
  } catch (error) {
    if (!alreadySent(error)) throw error;
  }
}

export async function sendText(to: Conversation, text: string, idempotencyKey: string): Promise<void> {
  await send(to, { type: "text", format: "plain", text }, idempotencyKey);
}

export async function sendImage(
  to: Conversation,
  image: { bytes: Uint8Array; mediaType: string; filename: string },
  idempotencyKey: string,
): Promise<void> {
  const { photon, projectId } = connect();
  const attachment = await photon.projects.uploadAttachment({
    path: { id: projectId },
    body: new File([new Uint8Array(image.bytes)], image.filename, { type: image.mediaType }),
  });
  await send(to, { type: "attachment", attachmentId: attachment.id }, idempotencyKey);
}

export async function setTyping(to: Conversation, active: boolean): Promise<void> {
  const { photon, projectId } = connect();
  await photon.projects
    .sendMessage({
      path: { id: projectId },
      body: { spaceId: to.spaceId, senderId: to.agentId, content: { type: "typing", active } },
    })
    .catch(() => undefined);
}

export async function markRead(to: Conversation, idempotencyKey: string): Promise<void> {
  const { photon, projectId } = connect();
  await photon.projects
    .markSpaceRead({
      path: { id: projectId, spaceId: to.spaceId },
      query: { actorId: to.agentId },
      headers: { idempotencyKey },
    })
    .catch(() => undefined);
}
