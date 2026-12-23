import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

import { computeStarLayout, createRng } from "../site/lib/sky-layout.js";

const seedsCode = readFileSync(new URL("../site/data/seeds.js", import.meta.url), "utf8");
const seedContext = { window: {} };
vm.runInNewContext(seedsCode, seedContext);
const seeds = seedContext.window.WISHWELL_SEEDS;

const desktopObstacles = [
  { x: 0, y: 0, width: 1440, height: 99, clearance: 10 },
  { x: 75, y: 167, width: 657, height: 519, clearance: 17 },
  { x: 643, y: 856, width: 153, height: 16, clearance: 9 },
  { x: 75, y: 856, width: 352, height: 16, clearance: 8 },
  { x: 919, y: 496, width: 551, height: 469, clearance: 4 },
];

test("a deterministic rng keeps its stream", () => {
  const left = createRng(42);
  const right = createRng(42);
  for (let index = 0; index < 8; index += 1) {
    const value = left();
    assert.equal(value, right());
    assert.ok(value >= 0 && value < 1);
  }
});

test("every sample wish gets a stable, readable place in the desktop sky", () => {
  const first = computeStarLayout(seeds, { width: 1440, height: 900 }, desktopObstacles);
  const second = computeStarLayout(seeds, { width: 1440, height: 900 }, desktopObstacles);
  assert.equal(first.length, seeds.length);
  assert.deepEqual(first, second);

  for (const star of first) {
    assert.equal(typeof star.id, "string");
    assert.ok(seeds.some((wish) => wish.id === star.id));
    assert.ok(Number.isFinite(star.x) && Number.isFinite(star.y));
    assert.ok(star.x > 0 && star.x < 1440 && star.y > 0 && star.y < 900);
    // Every star sits outside the writing and the illustrated well.
    const inHero = star.x > 75 && star.x < 732 && star.y > 167 && star.y < 686;
    const inWell = star.x > 919 && star.x < 1470 && star.y > 496 && star.y < 965;
    assert.equal(inHero, false, `${star.id} should not cover hero copy`);
    assert.equal(inWell, false, `${star.id} should not cover the well`);
  }
  for (let left = 0; left < first.length; left += 1) {
    for (let right = left + 1; right < first.length; right += 1) {
      const gap = Math.hypot(first[left].x - first[right].x, first[left].y - first[right].y);
      assert.ok(gap > 55, `${first[left].id} and ${first[right].id} are too close (${gap})`);
    }
  }
});

test("a phone still receives all twelve opening stars, away from words and stone", () => {
  const obstacles = [
    { x: 0, y: 0, width: 390, height: 70, clearance: 10 },
    { x: 20, y: 116, width: 350, height: 381, clearance: 17 },
    { x: 218.2, y: 699.9, width: 203.6, height: 173.5, clearance: 4 },
  ];
  const layout = computeStarLayout(seeds, { width: 390, height: 844 }, obstacles);
  assert.equal(layout.length, seeds.length);
  for (const star of layout) {
    assert.ok(star.x >= 0 && star.x <= 390 && star.y >= 0 && star.y <= 844);
    const inHero = star.x > 20 && star.x < 370 && star.y > 116 && star.y < 497;
    assert.equal(inHero, false, `${star.id} should not cover the phone hero`);
    const insideWell = star.x > 218 && star.x < 422 && star.y > 700 && star.y < 874;
    assert.equal(insideWell, false, `${star.id} should not sit behind the inked well`);
  }
});

test("dense nights keep every wish and every coordinate finite", () => {
  const many = Array.from({ length: 80 }, (_, index) => ({
    id: `issue-${index + 1}`,
    color: ["gold", "tide", "rose", "dusk", "ember"][index % 5],
  }));
  const layout = computeStarLayout(many, { width: 1440, height: 900 }, desktopObstacles);
  assert.equal(layout.length, 80);
  for (const star of layout) {
    assert.ok(Number.isFinite(star.x) && Number.isFinite(star.y));
    assert.ok(star.x >= 0 && star.x <= 1440);
    assert.ok(star.y >= 0 && star.y <= 900);
    assert.ok(star.core > 0 && star.core < 8);
    assert.ok(["gold", "tide", "rose", "dusk", "ember"].includes(star.color));
  }
});

test("empty lists and zero-sized viewports are harmless", () => {
  assert.deepEqual(computeStarLayout([], { width: 1440, height: 900 }, []), []);
  assert.deepEqual(computeStarLayout(seeds, { width: 0, height: 900 }, []), []);
  assert.deepEqual(computeStarLayout(null, { width: 1440, height: 900 }, []), []);
});
