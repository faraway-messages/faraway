import { createHook, sleep } from "workflow";
import { start } from "workflow/api";
import { HookForceClaimedError } from "workflow/errors";
import { onMessages, onWake, wakeAt, type Runtime } from "../engine.ts";
import type { Inbound } from "../inbound.ts";
import type { Player } from "../state.ts";
import { inboxToken } from "./inbox.ts";
import * as steps from "./steps.ts";

const GATHER_MS = 4_000;
const MAX_BATCH = 8;
const RETRY_MS = 10 * 60_000;
const CHAPTER_MS = 7 * 24 * 60 * 60_000;

export interface Chapter {
  spaceId: string;
  player?: Player;
  messages?: Inbound[];
}

type Inbox = ReturnType<typeof openInbox>;

function openInbox(spaceId: string, takeOver: boolean) {
  const token = inboxToken(spaceId);
  const hook = createHook<Inbound>(takeOver ? { token, experimental_force: true } : { token });
  let next = hook.then((message) => message);
  const take = async (): Promise<Inbound> => {
    const message = await next;
    next = hook.then((later) => later);
    return message;
  };
  return {
    take,
    async receive(until: Date | undefined): Promise<Inbound | undefined> {
      if (!until) return take();
      const message = await Promise.race([next, sleep(until).then(() => undefined)]);
      if (message) next = hook.then((later) => later);
      return message;
    },
    async drain(): Promise<Inbound[]> {
      const leftovers: Inbound[] = [];
      try {
        for (;;) leftovers.push(await take());
      } catch (error) {
        if (HookForceClaimedError.is(error)) return leftovers;
        throw error;
      }
    },
  };
}

async function gather(inbox: Inbox, first: readonly Inbound[]): Promise<Inbound[]> {
  const batch = [...first];
  while (batch.length < MAX_BATCH) {
    const more = await inbox.receive(new Date(Date.now() + GATHER_MS));
    if (!more) break;
    batch.push(more);
  }
  return batch;
}

async function attempt<T>(work: () => Promise<T>): Promise<T | undefined> {
  try {
    return await work();
  } catch (error) {
    if (HookForceClaimedError.is(error)) throw error;
    console.error("Faraway turn failed", error);
    return undefined;
  }
}

function earliest(...dates: (Date | undefined)[]): Date | undefined {
  return dates.reduce<Date | undefined>((soonest, date) => (date && (!soonest || date < soonest) ? date : soonest), undefined);
}

async function handOff(inbox: Inbox, player: Player): Promise<void> {
  await start(traveler, [{ spaceId: player.spaceId, player }], { deploymentId: "latest" });
  const leftovers = await inbox.drain();
  if (leftovers.length) await steps.forward(inboxToken(player.spaceId), leftovers);
}

export async function traveler(chapter: Chapter): Promise<void> {
  "use workflow";
  const inbox = openInbox(chapter.spaceId, chapter.player !== undefined);
  const settings = await steps.loadSettings();
  const runtime: Runtime = {
    settings,
    now: () => new Date(),
    random: () => Math.random(),
    story: {
      meet: steps.meet,
      chatAtHome: steps.chatAtHome,
      setOffAlone: steps.setOffAlone,
      planTrip: steps.planTrip,
      writeLeg: steps.writeLeg,
      replyOnRoad: steps.replyOnRoad,
    },
    courier: { read: steps.read, deliver: steps.deliver, postcard: steps.postcard },
  };
  const refreshAt = new Date(Date.now() + CHAPTER_MS);
  let player = chapter.player;
  let waiting = chapter.messages ?? [];
  let retryAt = new Date(0);

  try {
    for (;;) {
      if (waiting.length) {
        const batch = await gather(inbox, waiting);
        waiting = [];
        const current = player;
        player = (await attempt(() => onMessages(current, batch, runtime))) ?? player;
        continue;
      }
      if (!player) {
        waiting = [await inbox.take()];
        continue;
      }

      const now = new Date();
      const due = wakeAt(player, now, settings);
      if (due && due <= now && retryAt <= now) {
        const before = player;
        const after = await attempt(() => onWake(before, runtime));
        if (!after) retryAt = new Date(now.getTime() + RETRY_MS);
        else if (before.trip && !after.trip) return handOff(inbox, after);
        else player = after;
        continue;
      }
      if (!player.trip && refreshAt <= now) return handOff(inbox, player);

      const wake = due && (due < retryAt ? retryAt : due);
      const message = await inbox.receive(earliest(wake, player.trip ? undefined : refreshAt));
      if (message) waiting = [message];
    }
  } catch (error) {
    if (!HookForceClaimedError.is(error)) throw error;
  }
}
