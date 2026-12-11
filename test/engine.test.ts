import assert from "node:assert/strict";
import { test } from "node:test";
import { onMessages, onWake, wakeAt, type Runtime, type Story } from "../src/engine.ts";
import type { Pace } from "../src/env.ts";
import type { Inbound } from "../src/inbound.ts";
import type { Player } from "../src/state.ts";

function game(pace: Pace, start: string, { postcards = false } = {}) {
  const log: string[] = [];
  let clock = new Date(start);
  let sent = 0;
  const story: Story = {
    async meet() {
      log.push("meet");
      return {
        name: "Pip",
        creature: "a moss sprite",
        look: "small and green",
        personality: "curious",
        quirk: "hums",
        voice: "short and bright",
        language: "English",
        home: "a teapot",
        greeting: ["Hi, I'm Pip!"],
      };
    },
    async chatAtHome(_player, messages, context) {
      log.push(context.justWoke ? "home:woke" : "home");
      const texts = messages.map((message) => message.text);
      return {
        bubbles: ["Okay!"],
        writing: null,
        pack: texts.filter((text) => text.startsWith("pack ")).map((text) => text.slice(5)),
        unpack: [],
        world: null,
        depart: texts.includes("go"),
      };
    },
    async setOffAlone() {
      log.push("alone");
      return { bubbles: ["Off I go."], writing: null, pack: ["map"], unpack: [], world: null, depart: true };
    },
    async planTrip(_player, context) {
      log.push(`plan:${context.slots.length}`);
      return {
        title: "The Long Way",
        world: "A valley of kites.",
        legs: context.slots.map((_, index) => ({
          place: `Place ${index}`,
          scene: "Wind.",
          offline: index === 1,
          question: null,
          postcard: false,
        })),
        souvenir: { name: "a kite string", story: "It hummed." },
      };
    },
    async writeLeg(_player, trip, context) {
      log.push(`leg:${context.index}:unread=${context.unread.length}`);
      return context.index === trip.plan.legs.length - 1
        ? { bubbles: ["Home!"], writing: null, picture: null, memory: "The kites sang." }
        : { bubbles: [`At place ${context.index}.`], writing: null, picture: null };
    },
    async replyOnRoad(_player, _trip, messages) {
      log.push("road");
      const asked = messages.some((message) => message.text.includes("photo"));
      return { bubbles: ["Still walking."], writing: null, wish: "find a lake", picture: asked ? "a lake at dusk" : null };
    },
  };
  const runtime: Runtime = {
    settings: { pace, timeZone: "Asia/Tokyo", postcards },
    now: () => clock,
    random: () => 0.5,
    story,
    courier: {
      async read(_to, key) {
        log.push(`read ${key}`);
      },
      async deliver(_to, bubbles, key) {
        log.push(`send ${key}: ${bubbles.join(" / ")}`);
      },
      async postcard(_to, prompt, key) {
        log.push(`postcard ${key}: ${prompt}`);
      },
    },
  };
  let player: Player | undefined;
  return {
    log,
    get player() {
      return player!;
    },
    at(time: string) {
      clock = new Date(time);
    },
    async text(text: string, messageId = `msg-${++sent}`) {
      const message: Inbound = {
        messageId,
        spaceId: "space",
        agentId: "agent",
        handle: "+819012345678",
        kind: "text",
        text,
        receivedAt: clock.toISOString(),
      };
      player = await onMessages(player, [message], runtime);
    },
    async wake() {
      const due = wakeAt(player, clock, runtime.settings);
      assert.ok(due, "something should be scheduled");
      if (due > clock) clock = due;
      player = await onWake(player!, runtime);
    },
    next: () => wakeAt(player, clock, runtime.settings),
  };
}

test("meeting, packing and setting off", async () => {
  const play = game("demo", "2026-12-12T01:00:00Z");
  await play.text("hello");
  assert.equal(play.player.traveler?.name, "Pip");
  assert.deepEqual(play.log.splice(0), ["read read:msg-1", "meet", "send msg-1:1: Hi, I'm Pip!"]);

  await play.text("pack an umbrella");
  await play.text("go");
  assert.deepEqual(play.player.bag, ["an umbrella"]);
  assert.equal(play.player.trip?.plan.legs.length, 6);
  assert.deepEqual(play.log.slice(-2), ["send msg-1:3: Okay!", "plan:6"]);
});

test("texts wait while the traveler is out of signal and are answered at the next leg", async () => {
  const play = game("demo", "2026-12-12T01:00:00Z");
  await play.text("hello");
  await play.text("go");
  await play.wake();
  await play.wake();
  play.log.length = 0;

  await play.text("are you there?");
  assert.equal(play.player.pending.length, 1);
  assert.deepEqual(play.log, []);

  await play.wake();
  assert.deepEqual(play.log, ["read read:msg-3", "leg:2:unread=1", "send msg-1:5: At place 2."]);
  assert.equal(play.player.pending.length, 0);

  await play.text("what do you see?");
  assert.deepEqual(play.log.slice(-2), ["road", "send msg-1:6: Still walking."]);
  assert.deepEqual(play.player.wishes, ["find a lake"]);
});

test("on the road the traveler sends a photo when asked, up to five a trip", async () => {
  const play = game("demo", "2026-12-12T01:00:00Z", { postcards: true });
  await play.text("hello");
  await play.text("go");
  await play.wake();

  await play.text("send me a photo");
  assert.deepEqual(play.log.slice(-2), ["send msg-1:4: Still walking.", "postcard msg-1:4:postcard: a lake at dusk"]);
  assert.equal(play.player.chat.at(-1)?.text, "[sent a picture: a lake at dusk]");

  for (let ask = 0; ask < 6; ask++) await play.text("another photo please");
  assert.equal(play.log.filter((entry) => entry.startsWith("postcard")).length, 5);
});

test("without a postcard model the traveler never sends a picture", async () => {
  const play = game("demo", "2026-12-12T01:00:00Z");
  await play.text("hello");
  await play.text("go");
  await play.wake();
  await play.text("send me a photo");
  assert.equal(play.log.some((entry) => entry.startsWith("postcard")), false);
});

test("coming home brings a souvenir and a memory", async () => {
  const play = game("demo", "2026-12-12T01:00:00Z");
  await play.text("hello");
  await play.text("pack a kite");
  await play.text("go");
  for (let leg = 0; leg < 6; leg++) await play.wake();
  assert.equal(play.player.trip, null);
  assert.deepEqual(play.player.bag, []);
  assert.deepEqual(play.player.memories, ["The kites sang."]);
  assert.deepEqual(
    play.player.souvenirs.map((souvenir) => souvenir.name),
    ["a kite string"],
  );
  assert.equal(play.player.quietTrips, 1);
});

test("at night the traveler sleeps and answers in the morning", async () => {
  const play = game("relaxed", "2026-12-12T05:00:00Z");
  await play.text("hello");
  play.at("2026-12-12T14:30:00Z");
  await play.text("still up?");
  assert.equal(play.player.pending.length, 1);
  const morning = play.next();
  assert.ok(morning && morning.toISOString() >= "2026-12-12T23:00:00.000Z" && morning.toISOString() < "2026-12-12T23:15:00.000Z");
  play.log.length = 0;
  await play.wake();
  assert.deepEqual(play.log, ["read read:msg-2", "home:woke", "send msg-1:2: Okay!"]);
});

test("a rested traveler sets off alone, but not after two trips nobody answered", async () => {
  const play = game("demo", "2026-12-12T01:00:00Z");
  await play.text("hello");
  await play.wake();
  assert.ok(play.log.includes("alone"));
  for (let trip = 0; trip < 2; trip++) {
    while (play.player.trip) await play.wake();
    if (trip === 0) await play.wake();
  }
  assert.equal(play.player.quietTrips, 2);
  assert.equal(play.next(), undefined);
});

test("a repeated delivery of the same message is ignored", async () => {
  const play = game("demo", "2026-12-12T01:00:00Z");
  await play.text("hello", "same");
  await play.text("hello", "same");
  assert.equal(play.log.filter((entry) => entry === "meet").length, 1);
  assert.equal(play.player.chat.length, 2);
});
