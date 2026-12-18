import { Hono } from "hono";
import { resumeHook, start } from "workflow/api";
import { HookConflictError, HookNotFoundError } from "workflow/errors";
import { allowedHandles, railwaySetupHint, webhookSecret } from "./env.ts";
import { readWebhook, type Inbound } from "./inbound.ts";
import { sendText } from "./photon.ts";
import { inboxToken } from "./workflows/inbox.ts";
import { traveler } from "./workflows/traveler.ts";

async function route(message: Inbound): Promise<void> {
  const setupHint = railwaySetupHint();
  if (setupHint) {
    await sendText(message, setupHint, `setup:${message.messageId}`);
    return;
  }
  const token = inboxToken(message.spaceId);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await resumeHook(token, message);
      return;
    } catch (error) {
      if (!HookNotFoundError.is(error)) throw error;
    }
    try {
      await start(traveler, [{ spaceId: message.spaceId, messages: [message] }], { hook: { token } });
      return;
    } catch (error) {
      if (!HookConflictError.is(error)) throw error;
    }
  }
  throw new Error(`Could not reach the traveler for space ${message.spaceId}`);
}

const app = new Hono();

app.get("/", (c) => c.text("Faraway is running."));

app.post("/photon/webhook", async (c) => {
  const result = readWebhook(await c.req.text(), c.req.raw.headers, webhookSecret(), allowedHandles());
  if (result.status === "rejected") return c.body(null, 401);
  if (result.status === "accepted") await route(result.inbound);
  return c.body(null, 204);
});

export default app;
