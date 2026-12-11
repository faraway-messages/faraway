import assert from "node:assert/strict";
import { test } from "node:test";
import { isNight, nextMorning, scheduleLegs, timeZoneFor } from "../src/clock.ts";

test("timeZoneFor prefers a valid configured zone, then the calling code", () => {
  assert.equal(timeZoneFor("+819012345678", "Europe/Paris"), "Europe/Paris");
  assert.equal(timeZoneFor("+819012345678", "Not/AZone"), "Asia/Tokyo");
  assert.equal(timeZoneFor("+85291234567", undefined), "Asia/Hong_Kong");
  assert.equal(timeZoneFor("+14155550123", undefined), "America/New_York");
  assert.equal(timeZoneFor("someone@example.com", undefined), "UTC");
});

test("night runs from 23:00 to 08:00 local time", () => {
  assert.equal(isNight(new Date("2026-12-11T14:30:00Z"), "Asia/Tokyo"), true);
  assert.equal(isNight(new Date("2026-12-11T23:30:00Z"), "Asia/Tokyo"), false);
  assert.equal(isNight(new Date("2026-12-11T22:59:00Z"), "Asia/Tokyo"), true);
  assert.equal(isNight(new Date("2026-12-11T23:00:00Z"), "Asia/Tokyo"), false);
  assert.equal(isNight(new Date("2026-12-11T13:59:00Z"), "Asia/Tokyo"), false);
});

test("nextMorning moves a night time to just after 08:00 local", () => {
  const morning = nextMorning(new Date("2026-12-11T15:00:00Z"), "Asia/Tokyo");
  assert.equal(isNight(morning, "Asia/Tokyo"), false);
  assert.ok(morning.getTime() - new Date("2026-12-11T23:00:00Z").getTime() < 15 * 60_000);
});

test("scheduleLegs keeps relaxed trips out of the night and in order", () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const times = scheduleLegs(new Date("2026-12-11T12:00:00Z"), "relaxed", "Asia/Tokyo", random);
  assert.equal(times.length, 10);
  times.forEach((time, index) => {
    assert.equal(isNight(time, "Asia/Tokyo"), false);
    if (index > 0) assert.ok(time > times[index - 1]!);
  });
});

test("the first leg comes soon after setting off, whatever the pace", () => {
  const departure = new Date("2026-12-12T01:00:00Z");
  const first = scheduleLegs(departure, "relaxed", "Asia/Tokyo", () => 1)[0]!;
  assert.equal(first.getTime() - departure.getTime(), 45 * 60_000);
});

test("scheduleLegs in demo pace fits in a few minutes and ignores the night", () => {
  const times = scheduleLegs(new Date("2026-12-11T15:00:00Z"), "demo", "Asia/Tokyo", () => 0.5);
  assert.equal(times.length, 6);
  assert.ok(times.at(-1)!.getTime() - new Date("2026-12-11T15:00:00Z").getTime() <= 6 * 130_000);
});
