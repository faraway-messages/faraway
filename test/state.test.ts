import assert from "node:assert/strict";
import { test } from "node:test";
import { addWish, keepLast, packBag } from "../src/state.ts";

test("packBag adds new items once, removes unpacked items and ignores case", () => {
  assert.deepEqual(packBag(["Umbrella", "rice ball"], ["umbrella", "old headphones", " "], ["RICE BALL"]), [
    "Umbrella",
    "old headphones",
  ]);
});

test("packBag keeps only the newest items when the bag overflows", () => {
  const bag = Array.from({ length: 12 }, (_, index) => `item ${index}`);
  assert.deepEqual(packBag(bag, ["kite"], []).slice(-2), ["item 11", "kite"]);
  assert.equal(packBag(bag, ["kite"], []).length, 12);
});

test("keepLast and addWish keep the most recent entries", () => {
  assert.deepEqual(keepLast([1, 2, 3, 4], 2), [3, 4]);
  assert.deepEqual(addWish(["a", "b", "c", "d"], "e"), ["b", "c", "d", "e"]);
  assert.deepEqual(addWish(["a"], null), ["a"]);
});
