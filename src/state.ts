import type { Inbound } from "./inbound.ts";
import type { Traveler, TripPlan } from "./story/schemas.ts";

export interface Line {
  from: "player" | "traveler";
  text: string;
  at: string;
}

export interface Souvenir {
  name: string;
  story: string;
  trip: string;
}

export interface Trip {
  id: string;
  plan: TripPlan;
  times: string[];
  delivered: number;
  playerSpoke: boolean;
  pictures: number;
}

export interface Player {
  id: string;
  spaceId: string;
  agentId: string;
  handle: string;
  timeZone: string;
  traveler: Traveler | null;
  world: string | null;
  bag: string[];
  wishes: string[];
  memories: string[];
  souvenirs: Souvenir[];
  chat: Line[];
  pending: Inbound[];
  trip: Trip | null;
  homeSince: string;
  quietTrips: number;
  turn: number;
  trips: number;
  seen: string[];
}

const LIMITS = { chat: 24, memories: 6, souvenirs: 12, wishes: 4, seen: 64, bag: 12 } as const;

export function keepLast<T>(items: readonly T[], limit: number): T[] {
  return items.slice(Math.max(0, items.length - limit));
}

export function remember(player: Player, lines: readonly Line[]): Player {
  return { ...player, chat: keepLast([...player.chat, ...lines], LIMITS.chat) };
}

export function markSeen(player: Player, messageIds: readonly string[]): Player {
  return { ...player, seen: keepLast([...player.seen, ...messageIds], LIMITS.seen) };
}

export function packBag(bag: readonly string[], pack: readonly string[], unpack: readonly string[]): string[] {
  const removed = new Set(unpack.map((item) => item.toLowerCase()));
  const kept = bag.filter((item) => !removed.has(item.toLowerCase()));
  const known = new Set(kept.map((item) => item.toLowerCase()));
  const added = pack.filter((item) => item.trim() && !known.has(item.toLowerCase()));
  return keepLast([...kept, ...added], LIMITS.bag);
}

export function addWish(wishes: readonly string[], wish: string | null): string[] {
  return wish ? keepLast([...wishes, wish], LIMITS.wishes) : [...wishes];
}

export function addMemory(memories: readonly string[], memory: string): string[] {
  return keepLast([...memories, memory], LIMITS.memories);
}

export function addSouvenir(souvenirs: readonly Souvenir[], souvenir: Souvenir): Souvenir[] {
  return keepLast([...souvenirs, souvenir], LIMITS.souvenirs);
}
