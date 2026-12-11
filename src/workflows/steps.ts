import { resumeHook } from "workflow/api";
import type { Settings } from "../engine.ts";
import { gameSettings } from "../env.ts";
import type { Ready } from "../game.ts";
import type { Inbound } from "../inbound.ts";
import { markRead, sendImage, sendText, setTyping, type Conversation } from "../photon.ts";
import type { Trip } from "../state.ts";
import * as compose from "../story/compose.ts";
import { paint } from "../story/model.ts";

export async function loadSettings(): Promise<Settings> {
  "use step";
  const { pace, world, traveler, timeZone, postcardModel } = gameSettings();
  return { pace, world, traveler, timeZone, postcards: Boolean(postcardModel) };
}

export async function meet(messages: readonly Inbound[], hints: Parameters<typeof compose.meet>[1]) {
  "use step";
  return compose.meet(messages, hints);
}

export async function chatAtHome(player: Ready, messages: readonly Inbound[], context: Parameters<typeof compose.chatAtHome>[2]) {
  "use step";
  return compose.chatAtHome(player, messages, context);
}

export async function setOffAlone(player: Ready, context: Parameters<typeof compose.setOffAlone>[1]) {
  "use step";
  return compose.setOffAlone(player, context);
}

export async function planTrip(player: Ready, context: Parameters<typeof compose.planTrip>[1]) {
  "use step";
  return compose.planTrip(player, context);
}

export async function writeLeg(player: Ready, trip: Trip, context: Parameters<typeof compose.writeLeg>[2]) {
  "use step";
  return compose.writeLeg(player, trip, context);
}

export async function replyOnRoad(
  player: Ready,
  trip: Trip,
  messages: readonly Inbound[],
  context: Parameters<typeof compose.replyOnRoad>[3],
) {
  "use step";
  return compose.replyOnRoad(player, trip, messages, context);
}

export async function read(to: Conversation, key: string): Promise<void> {
  "use step";
  await markRead(to, key);
  await setTyping(to, true);
}

function typingTime(text: string): number {
  return Math.min(4_000, 1_000 + text.length * 25);
}

export async function deliver(to: Conversation, bubbles: readonly string[], key: string): Promise<void> {
  "use step";
  for (const [index, text] of bubbles.entries()) {
    await setTyping(to, true);
    await new Promise((resolve) => setTimeout(resolve, typingTime(text)));
    await sendText(to, text, `${key}:${index}`);
  }
}

export async function postcard(to: Conversation, prompt: string, key: string): Promise<void> {
  "use step";
  const picture = await paint(prompt);
  if (!picture) return;
  const extension = picture.mediaType.split("/")[1]?.replace("jpeg", "jpg") ?? "png";
  await sendImage(to, { ...picture, filename: `postcard.${extension}` }, key);
}

export async function forward(token: string, messages: readonly Inbound[]): Promise<void> {
  "use step";
  for (const message of messages) await resumeHook(token, message);
}
