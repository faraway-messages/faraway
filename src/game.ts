import { nextMorning, PACE_PROFILES, sleepsAt } from "./clock.ts";
import type { Pace } from "./env.ts";
import type { Inbound } from "./inbound.ts";
import {
  addMemory,
  addSouvenir,
  addWish,
  markSeen,
  packBag,
  remember,
  type Line,
  type Player,
  type Trip,
} from "./state.ts";
import type { HomeTurn, Homecoming, Letter, RoadTurn, Traveler, TripPlan } from "./story/schemas.ts";

const QUIET_TRIPS_BEFORE_WAITING = 2;
const PICTURES_PER_TRIP = 5;

export type Ready = Player & { traveler: Traveler };

export type Camera = "ready" | "home" | "spent" | "none";

export function newPlayer(first: Inbound, timeZone: string, now: Date): Player {
  return {
    id: first.messageId,
    spaceId: first.spaceId,
    agentId: first.agentId,
    handle: first.handle,
    timeZone,
    traveler: null,
    world: null,
    bag: [],
    wishes: [],
    memories: [],
    souvenirs: [],
    chat: [],
    pending: [],
    trip: null,
    homeSince: now.toISOString(),
    quietTrips: 0,
    turn: 0,
    trips: 0,
    seen: [],
  };
}

export function isReady(player: Player): player is Ready {
  return player.traveler !== null;
}

export function unseen(player: Player, batch: readonly Inbound[]): Inbound[] {
  const seen = new Set(player.seen);
  return batch.filter((message) => {
    if (seen.has(message.messageId)) return false;
    seen.add(message.messageId);
    return true;
  });
}

export function hasSignal(player: Player, now: Date, pace: Pace): boolean {
  if (sleepsAt(now, pace, player.timeZone)) return false;
  const trip = player.trip;
  if (!trip || trip.delivered === 0) return true;
  return !trip.plan.legs[trip.delivered - 1]?.offline;
}

export function nextWake(player: Player, now: Date, pace: Pace): Date | undefined {
  if (player.trip) return new Date(player.trip.times[player.trip.delivered] ?? now);
  if (!player.traveler) return undefined;
  const wakeForUnread = player.pending.length ? nextMorning(now, player.timeZone) : undefined;
  if (player.quietTrips >= QUIET_TRIPS_BEFORE_WAITING) return wakeForUnread;
  let restless = new Date(Date.parse(player.homeSince) + PACE_PROFILES[pace].restAtHome);
  if (sleepsAt(restless, pace, player.timeZone)) restless = nextMorning(restless, player.timeZone);
  return wakeForUnread && wakeForUnread < restless ? wakeForUnread : restless;
}

function lines(from: Line["from"], texts: readonly string[], now: Date): Line[] {
  return texts.map((text) => ({ from, text, at: now.toISOString() }));
}

function heard(messages: readonly Inbound[], now: Date): Line[] {
  return lines(
    "player",
    messages.map((message) =>
      message.kind === "picture" ? "[a picture]" : message.kind === "voice" ? "[a voice message]" : message.text,
    ),
    now,
  );
}

export function receive(player: Player, messages: readonly Inbound[]): Player {
  const trip = player.trip && { ...player.trip, playerSpoke: true };
  return { ...markSeen(player, messages.map((message) => message.messageId)), trip, quietTrips: 0 };
}

export function queueUnread(player: Player, messages: readonly Inbound[]): Player {
  return { ...receive(player, messages), pending: [...player.pending, ...messages] };
}

export function takeTurn(player: Player): { player: Player; turn: number } {
  const turn = player.turn + 1;
  return { player: { ...player, turn }, turn };
}

export function meetTraveler(player: Player, traveler: Traveler, messages: readonly Inbound[], now: Date): Player {
  return remember({ ...player, traveler, homeSince: now.toISOString() }, [
    ...heard(messages, now),
    ...lines("traveler", traveler.greeting, now),
  ]);
}

export function applyHomeTurn(player: Player, turn: HomeTurn, messages: readonly Inbound[], now: Date): Player {
  return remember(
    {
      ...player,
      bag: packBag(player.bag, turn.pack, turn.unpack),
      world: turn.world ?? player.world,
      pending: [],
    },
    [...heard(messages, now), ...lines("traveler", turn.bubbles, now)],
  );
}

export function applyRoadTurn(player: Player, turn: RoadTurn, messages: readonly Inbound[], now: Date): Player {
  return remember({ ...player, wishes: addWish(player.wishes, turn.wish) }, [
    ...heard(messages, now),
    ...lines("traveler", turn.bubbles, now),
  ]);
}

export function camera(player: Player, postcards: boolean): Camera {
  if (!postcards) return "none";
  if (!player.trip) return "home";
  return player.trip.pictures < PICTURES_PER_TRIP ? "ready" : "spent";
}

export function notePicture(player: Player, picture: string, now: Date): Player {
  const trip = player.trip && { ...player.trip, pictures: player.trip.pictures + 1 };
  return remember({ ...player, trip }, lines("traveler", [`[sent a picture: ${picture}]`], now));
}

export function beginTrip(player: Player, plan: TripPlan, times: readonly Date[]): Player {
  const legs = plan.legs.slice(0, times.length);
  const trip: Trip = {
    id: `trip-${player.trips + 1}`,
    plan: { ...plan, legs },
    times: times.slice(0, legs.length).map((time) => time.toISOString()),
    delivered: 0,
    playerSpoke: false,
    pictures: 0,
  };
  return { ...player, trip, trips: player.trips + 1 };
}

export function applyLeg(player: Player, letter: Letter | Homecoming, now: Date): Player {
  const trip = player.trip;
  if (!trip) return player;
  const told = remember(
    { ...player, pending: [], trip: { ...trip, delivered: trip.delivered + 1 } },
    [...heard(player.pending, now), ...lines("traveler", letter.bubbles, now)],
  );
  if (trip.delivered + 1 < trip.plan.legs.length) return told;
  return {
    ...told,
    trip: null,
    bag: [],
    wishes: [],
    homeSince: now.toISOString(),
    quietTrips: trip.playerSpoke ? 0 : player.quietTrips + 1,
    memories: "memory" in letter ? addMemory(player.memories, letter.memory) : player.memories,
    souvenirs: addSouvenir(player.souvenirs, { ...trip.plan.souvenir, trip: trip.plan.title }),
  };
}
