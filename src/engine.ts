import { describeLocalTime, scheduleLegs, sleepsAt, timeZoneFor } from "./clock.ts";
import type { Pace } from "./env.ts";
import {
  applyHomeTurn,
  applyLeg,
  applyRoadTurn,
  beginTrip,
  camera,
  hasSignal,
  isReady,
  meetTraveler,
  newPlayer,
  nextWake,
  notePicture,
  queueUnread,
  receive,
  takeTurn,
  unseen,
  type Camera,
  type Ready,
} from "./game.ts";
import type { Inbound } from "./inbound.ts";
import type { Conversation } from "./photon.ts";
import type { Player, Trip } from "./state.ts";
import type { HomeTurn, Homecoming, Letter, RoadTurn, Traveler, TripPlan } from "./story/schemas.ts";

export interface Settings {
  pace: Pace;
  world?: string;
  traveler?: string;
  timeZone?: string;
  postcards: boolean;
}

export interface Story {
  meet(
    messages: readonly Inbound[],
    hints: { traveler?: string; world?: string; localTime: string; bedtime: boolean },
  ): Promise<Traveler>;
  chatAtHome(
    player: Ready,
    messages: readonly Inbound[],
    context: { localTime: string; justWoke: boolean; world: string | undefined; camera: "home" | "none" },
  ): Promise<HomeTurn>;
  setOffAlone(player: Ready, context: { localTime: string }): Promise<HomeTurn>;
  planTrip(
    player: Ready,
    context: { slots: readonly string[]; world: string | undefined; postcards: boolean },
  ): Promise<TripPlan>;
  writeLeg(
    player: Ready,
    trip: Trip,
    context: { index: number; localTime: string; unread: readonly Inbound[]; camera: Camera },
  ): Promise<Letter | Homecoming>;
  replyOnRoad(
    player: Ready,
    trip: Trip,
    messages: readonly Inbound[],
    context: { localTime: string; camera: Camera },
  ): Promise<RoadTurn>;
}

export interface Courier {
  read(to: Conversation, key: string): Promise<void>;
  deliver(to: Conversation, bubbles: readonly string[], key: string): Promise<void>;
  postcard(to: Conversation, prompt: string, key: string): Promise<void>;
}

export interface Runtime {
  settings: Settings;
  now(): Date;
  random(): number;
  story: Story;
  courier: Courier;
}

function conversation(player: Player): Conversation {
  return { spaceId: player.spaceId, agentId: player.agentId };
}

function localTime(player: Player, at: Date): string {
  return describeLocalTime(at, player.timeZone);
}

async function read(player: Player, messages: readonly Inbound[], runtime: Runtime): Promise<void> {
  const last = messages.at(-1);
  if (last) await runtime.courier.read(conversation(player), `read:${last.messageId}`);
}

async function say(player: Player, bubbles: readonly string[], runtime: Runtime): Promise<Player> {
  const { player: next, turn } = takeTurn(player);
  await runtime.courier.deliver(conversation(player), bubbles, `${player.id}:${turn}`);
  return next;
}

async function snap(player: Player, picture: string | null, now: Date, runtime: Runtime): Promise<Player> {
  if (!picture) return player;
  await runtime.courier.postcard(conversation(player), picture, `${player.id}:${player.turn}:postcard`);
  return notePicture(player, picture, now);
}

async function depart(player: Ready, now: Date, runtime: Runtime): Promise<Player> {
  const times = scheduleLegs(now, runtime.settings.pace, player.timeZone, runtime.random);
  const plan = await runtime.story.planTrip(player, {
    slots: times.map((time) => localTime(player, time)),
    world: runtime.settings.world,
    postcards: runtime.settings.postcards,
  });
  return beginTrip(player, plan, times);
}

async function welcome(player: Player, messages: readonly Inbound[], now: Date, runtime: Runtime): Promise<Player> {
  const heard = receive(player, messages);
  await read(heard, messages, runtime);
  const traveler = await runtime.story.meet(messages, {
    traveler: runtime.settings.traveler,
    world: runtime.settings.world,
    localTime: localTime(player, now),
    bedtime: sleepsAt(now, runtime.settings.pace, player.timeZone),
  });
  const spoken = await say(heard, traveler.greeting, runtime);
  return meetTraveler(spoken, traveler, messages, now);
}

async function answerAtHome(
  player: Ready,
  messages: readonly Inbound[],
  now: Date,
  justWoke: boolean,
  runtime: Runtime,
): Promise<Player> {
  const turn = await runtime.story.chatAtHome(player, messages, {
    localTime: localTime(player, now),
    justWoke,
    world: runtime.settings.world,
    camera: runtime.settings.postcards ? "home" : "none",
  });
  const spoken = await say(player, turn.bubbles, runtime);
  const updated = applyHomeTurn(spoken, turn, messages, now);
  return turn.depart && isReady(updated) ? depart(updated, now, runtime) : updated;
}

export async function onMessages(
  existing: Player | undefined,
  messages: readonly Inbound[],
  runtime: Runtime,
): Promise<Player | undefined> {
  const first = messages[0];
  if (!first) return existing;
  const now = runtime.now();
  const player = existing ?? newPlayer(first, timeZoneFor(first.handle, runtime.settings.timeZone), now);
  const fresh = unseen(player, messages);
  if (fresh.length === 0) return player;
  if (!isReady(player)) return welcome(player, fresh, now, runtime);
  if (!hasSignal(player, now, runtime.settings.pace)) return queueUnread(player, fresh);

  const listening: Ready = { ...receive(player, fresh), traveler: player.traveler };
  await read(listening, fresh, runtime);
  const trip = listening.trip;
  if (!trip) return answerAtHome(listening, fresh, now, false, runtime);

  const lens = camera(listening, runtime.settings.postcards);
  const turn = await runtime.story.replyOnRoad(listening, trip, fresh, { localTime: localTime(listening, now), camera: lens });
  const spoken = await say(listening, turn.bubbles, runtime);
  return snap(applyRoadTurn(spoken, turn, fresh, now), lens === "ready" ? turn.picture : null, now, runtime);
}

export async function onWake(player: Player, runtime: Runtime): Promise<Player> {
  if (!isReady(player)) return player;
  const now = runtime.now();
  const trip = player.trip;

  if (trip) {
    const due = trip.times[trip.delivered];
    if (!due || now < new Date(due)) return player;
    const unread = player.pending;
    await read(player, unread, runtime);
    const lens = camera(player, runtime.settings.postcards);
    const letter = await runtime.story.writeLeg(player, trip, {
      index: trip.delivered,
      localTime: localTime(player, now),
      unread,
      camera: lens,
    });
    const spoken = await say(player, letter.bubbles, runtime);
    return snap(applyLeg(spoken, letter, now), lens === "ready" ? letter.picture : null, now, runtime);
  }

  if (sleepsAt(now, runtime.settings.pace, player.timeZone)) return player;

  if (player.pending.length) {
    const unread = player.pending;
    await read(player, unread, runtime);
    return answerAtHome(player, unread, now, true, runtime);
  }

  const restless = nextWake(player, now, runtime.settings.pace);
  if (!restless || now < restless) return player;
  const turn = await runtime.story.setOffAlone(player, { localTime: localTime(player, now) });
  const spoken = await say(player, turn.bubbles, runtime);
  const packed = applyHomeTurn(spoken, turn, [], now);
  return isReady(packed) ? depart(packed, now, runtime) : packed;
}

export function wakeAt(player: Player | undefined, now: Date, settings: Settings): Date | undefined {
  return player ? nextWake(player, now, settings.pace) : undefined;
}
