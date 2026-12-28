// Run with: node test/progress.test.js
import assert from "node:assert/strict";
import { splitLevels, starsFor, Stars } from "../progress.js";

const measures = (count) => Array.from({ length: count }, (_, i) => ({ start: i * 4, number: i + 1 }));
const song = (count, midi) => Array.from({ length: count * 4 }, (_, i) => ({ start: i, midis: [midi(i)] }));
const ranges = (levels) => levels.map(({ from, to }) => [from, to]);

const levels = splitLevels(song(12, (i) => i), measures(12));
assert.deepEqual(ranges(levels), [[0, 16], [16, 32], [32, 48], [0, 48]]);
assert.deepEqual(levels.map((l) => l.whole), [false, false, false, true]);

const repeated = splitLevels(song(8, (i) => i % 16), measures(8));
assert.deepEqual(ranges(repeated), [[0, 16], [0, 32]], "a repeated passage makes one level");

const short = splitLevels(song(9, (i) => i).slice(0, 34), measures(9));
assert.deepEqual(ranges(short), [[0, 16], [16, 34], [0, 34]], "a short ending joins the level before");

const single = splitLevels(song(3, (i) => i), measures(3));
assert.deepEqual(ranges(single), [[0, 12]]);
assert.ok(single[0].whole);
assert.deepEqual(splitLevels([], measures(3)), []);

const results = (clean, corrected, skipped = 0) => [
  ...Array(clean).fill("clean"),
  ...Array(corrected).fill("corrected"),
  ...Array(skipped).fill("skipped"),
];
assert.equal(starsFor(results(9, 1)), 3);
assert.equal(starsFor(results(7, 3)), 2);
assert.equal(starsFor(results(0, 10)), 1);
assert.equal(starsFor(results(4, 0, 6)), 0);
assert.equal(starsFor([]), 0);

const saved = new Map();
const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
const stars = new Stars(storage);
stars.save(2, "Waltz", "left", "castle", "0");
stars.save(1, "Waltz", "left", "castle", "0");
stars.save(3, "Waltz", "right", "castle", "0");
assert.equal(new Stars(storage).get("Waltz", "left", "castle", "0"), 2, "the best result is kept");
assert.equal(new Stars(storage).total, 5);
console.log("OK");
