import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { test } from "node:test";
import { isAllowed, readWebhook } from "../src/inbound.ts";

const secret = `whsec_${randomBytes(32).toString("base64")}`;

function sign(body: string, id = "evt_test"): Headers {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return new Headers({ "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": `v1,${signature}` });
}

function received(content: unknown, overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    id: "evt_test",
    type: "message.received",
    createdAt: "2026-12-11T12:00:00Z",
    data: {
      object: {
        id: "pho_msg_1",
        platform: "imessage",
        status: "received",
        content,
        sentBy: { platform: "imessage", id: "pho_usr_player", kind: "human", handle: "+819012345678" },
        receivedBy: { platform: "imessage", id: "pho_usr_agent", kind: "agent", handle: "+14155550100" },
        space: { platform: "imessage", id: "pho_spc_1", participantIds: ["pho_usr_agent", "pho_usr_player"] },
        timestamps: { receivedAt: "2026-12-11T12:00:00Z" },
        ...overrides,
      },
    },
  });
}

test("rejects unsigned deliveries", () => {
  const body = received({ type: "text", format: "plain", text: "hi" });
  assert.deepEqual(readWebhook(body, new Headers(), secret, []), { status: "rejected" });
});

test("accepts a signed text from a person", () => {
  const body = received({ type: "text", format: "plain", text: "  where are you?  " });
  const result = readWebhook(body, sign(body), secret, []);
  assert.equal(result.status, "accepted");
  assert.deepEqual(result.status === "accepted" && result.inbound, {
    messageId: "pho_msg_1",
    spaceId: "pho_spc_1",
    agentId: "pho_usr_agent",
    handle: "+819012345678",
    kind: "text",
    text: "where are you?",
    receivedAt: "2026-12-11T12:00:00Z",
  });
});

test("keeps pictures and voice messages without their content", () => {
  const picture = received({ type: "attachment", attachmentId: "pho_att_1" });
  const voice = received({ type: "voice", attachmentId: "pho_att_2" });
  const pictureResult = readWebhook(picture, sign(picture), secret, []);
  const voiceResult = readWebhook(voice, sign(voice), secret, []);
  assert.equal(pictureResult.status === "accepted" && pictureResult.inbound.kind, "picture");
  assert.equal(voiceResult.status === "accepted" && voiceResult.inbound.kind, "voice");
});

test("ignores agents, group chats, other events and other channels", () => {
  const text = { type: "text", format: "plain", text: "hi" };
  const cases = [
    received(text, { sentBy: { platform: "imessage", id: "pho_usr_agent", kind: "agent", handle: "+14155550100" } }),
    received(text, { space: { platform: "imessage", id: "pho_spc_2", participantIds: ["a", "b", "c"] } }),
    received({ type: "reaction", reaction: "👍" }),
    received(text, { platform: "sms" }),
    JSON.stringify({ id: "evt_test", type: "webhook.ping", data: {} }),
  ];
  for (const body of cases) assert.deepEqual(readWebhook(body, sign(body), secret, []), { status: "ignored" });
});

test("allowlists compare phone numbers by digits and emails case-insensitively", () => {
  assert.equal(isAllowed("+81 90-1234-5678", ["+819012345678"]), true);
  assert.equal(isAllowed("Friend@Example.com", ["friend@example.com"]), true);
  assert.equal(isAllowed("+14155550123", ["+819012345678"]), false);
  assert.equal(isAllowed("+14155550123", []), true);
});
