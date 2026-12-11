import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { styleText } from "node:util";
import { describeLocalTime } from "./clock.ts";
import { onMessages, onWake, wakeAt, type Courier, type Runtime } from "./engine.ts";
import { gameSettings } from "./env.ts";
import type { Inbound } from "./inbound.ts";
import type { Player } from "./state.ts";
import * as story from "./story/compose.ts";
import { paint } from "./story/model.ts";

interface Save {
  player: Player | undefined;
  at: string;
  sent: number;
}

const SAVE_DIR = ".data";
const SAVE_FILE = `${SAVE_DIR}/play.json`;
const TICK_MS = 500;
const UNITS: Record<string, number> = { m: 60_000, h: 3_600_000, d: 86_400_000 };

if (!process.env.AI_GATEWAY_API_KEY && !process.env.OPENROUTER_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
  console.error("Add AI_GATEWAY_API_KEY or OPENROUTER_API_KEY to .env.local, then run npm run play again.");
  process.exit(1);
}

const interactive = process.stdin.isTTY === true;
const config = gameSettings();
const timeZone = config.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
let minutesPerSecond = Number(process.env.PLAY_SPEED ?? 10);
let save: Save = process.argv.includes("--new") ? newSave() : await load();
let working = false;
let pausedUntil = 0;
let queue = Promise.resolve();

function newSave(): Save {
  return { player: undefined, at: new Date().toISOString(), sent: 0 };
}

async function load(): Promise<Save> {
  try {
    return JSON.parse(await readFile(SAVE_FILE, "utf8")) as Save;
  } catch {
    return newSave();
  }
}

async function persist(): Promise<void> {
  await mkdir(SAVE_DIR, { recursive: true });
  await writeFile(SAVE_FILE, JSON.stringify(save, null, 2));
}

const now = () => new Date(save.at);
const stamp = () => describeLocalTime(now(), timeZone);

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: interactive });
rl.setPrompt(styleText("cyan", "you › "));

function print(line: string): void {
  if (interactive) {
    process.stdout.clearLine(0);
    process.stdout.cursorTo(0);
  }
  console.log(line);
  if (interactive) rl.prompt(true);
}

const courier: Courier = {
  async read() {
    print(styleText("dim", `      Read · ${stamp()}`));
  },
  async deliver(_to, bubbles) {
    const name = save.player?.traveler?.name ?? "✉";
    for (const text of bubbles) print(`${styleText("yellow", name)} ${styleText("dim", stamp())}\n  ${text}`);
  },
  async postcard(_to, prompt, key) {
    const picture = await paint(prompt);
    if (!picture) return print(styleText("magenta", `  [postcard] ${prompt}`));
    const file = `${SAVE_DIR}/${key.replaceAll(":", "-")}.${picture.mediaType.split("/")[1] ?? "png"}`;
    await writeFile(file, picture.bytes);
    print(styleText("magenta", `  [postcard] ${file}`));
  },
};

const runtime: Runtime = {
  settings: {
    pace: config.pace,
    world: config.world,
    traveler: config.traveler,
    timeZone,
    postcards: Boolean(config.postcardModel),
  },
  now,
  random: Math.random,
  story,
  courier,
};

function run(task: () => Promise<void>): Promise<void> {
  queue = queue.then(async () => {
    working = true;
    try {
      await task();
    } catch (error) {
      pausedUntil = Date.now() + 15_000;
      print(styleText("red", `  ${error instanceof Error ? error.message : String(error)}`));
    } finally {
      working = false;
      await persist();
    }
  });
  return queue;
}

async function wakeUntil(target: Date): Promise<void> {
  for (;;) {
    const due = wakeAt(save.player, now(), runtime.settings);
    if (!save.player || !due || due > target) break;
    if (due > now()) save.at = due.toISOString();
    const before = save.player;
    save.player = await onWake(before, runtime);
    if (save.player === before) break;
  }
  if (target > now()) save.at = target.toISOString();
}

function text(body: string): Promise<void> {
  return run(async () => {
    if (!interactive) print(`${styleText("cyan", "you")} ${styleText("dim", stamp())}\n  ${body}`);
    const message: Inbound = {
      messageId: `local-${++save.sent}`,
      spaceId: "local",
      agentId: "traveler",
      handle: "local",
      kind: "text",
      text: body,
      receivedAt: now().toISOString(),
    };
    const before = save.player?.pending.length ?? 0;
    save.player = await onMessages(save.player, [message], runtime);
    if ((save.player?.pending.length ?? 0) > before) print(styleText("dim", "      Delivered"));
  });
}

function status(): void {
  const player = save.player;
  const trip = player?.trip;
  const due = wakeAt(player, now(), runtime.settings);
  print(
    styleText("dim", [
      `  ${stamp()} (${timeZone}), ${minutesPerSecond} min per second, pace ${runtime.settings.pace}`,
      `  ${!player?.traveler ? "no traveler yet: say hi" : trip ? `on "${trip.plan.title}", leg ${trip.delivered + 1} of ${trip.plan.legs.length}` : "at home"}`,
      `  bag: ${player?.bag.join(", ") || "empty"}; unread: ${player?.pending.length ?? 0}`,
      `  next: ${due ? describeLocalTime(due, timeZone) : "waiting for you"}`,
    ].join("\n")),
  );
}

function command(line: string): Promise<void> | void {
  const [name, argument = ""] = line.slice(1).split(/\s+/, 2);
  if (name === "quit") return rl.close();
  if (name === "status") return run(async () => status());
  if (name === "speed") {
    minutesPerSecond = Number(argument) || minutesPerSecond;
    return run(async () => status());
  }
  if (name === "skip") {
    return run(async () => {
      const due = wakeAt(save.player, now(), runtime.settings);
      if (due) await wakeUntil(due);
      else print(styleText("dim", "  Nothing is scheduled: the traveler is waiting to hear from you."));
    });
  }
  if (name === "wait") {
    const match = /^(\d+(?:\.\d+)?)([mhd])$/.exec(argument);
    if (!match) return run(async () => print(styleText("dim", "  Try /wait 30m, /wait 3h or /wait 1d.")));
    return run(() => wakeUntil(new Date(now().getTime() + Number(match[1]) * UNITS[match[2]!]!)));
  }
  return run(async () => print(styleText("dim", "  Commands: /status, /skip, /wait 3h, /speed 30, /quit")));
}

rl.on("line", (line) => {
  const body = line.trim();
  if (body.startsWith("/")) void command(body);
  else if (body) void text(body);
  if (interactive) rl.prompt();
});

rl.on("close", () => {
  void queue.then(() => process.exit(0));
});

if (interactive) {
  setInterval(() => {
    if (working || Date.now() < pausedUntil) return;
    void run(() => wakeUntil(new Date(now().getTime() + (minutesPerSecond * 60_000 * TICK_MS) / 1000)));
  }, TICK_MS);
}

print(
  styleText("dim", [
    "Faraway, played in your terminal. Time runs fast here; /skip jumps to the next thing that happens.",
    save.player?.traveler ? `Welcome back. ${save.player.traveler.name} remembers you.` : "Say hi to meet your traveler.",
  ].join("\n")),
);
if (interactive) status();
