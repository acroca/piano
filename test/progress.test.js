// Run with: node test/progress.test.js
import assert from "node:assert/strict";
import { barStarts, Best, splitBars, splitConcerts, splitLevels, splitPhrases, starsFor, Stars } from "../progress.js";

const measures = (count) => Array.from({ length: count }, (_, i) => i * 4); // the starts of the bars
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

const concerts = splitConcerts(song(20, (i) => i), measures(20));
assert.deepEqual(ranges(concerts), [[0, 16], [0, 40], [0, 80]]);
assert.deepEqual(concerts.map((c) => c.whole), [false, false, true]);
assert.deepEqual(ranges(splitConcerts(song(8, (i) => i), measures(8))), [[0, 16], [0, 32]]);
assert.deepEqual(ranges(splitConcerts(song(3, (i) => i), measures(3))), [[0, 12]]);
assert.deepEqual(splitConcerts([], measures(3)), []);

const bars = (...starts) => barStarts(starts.map((start) => ({ start })));
assert.deepEqual(bars(0, 4, 8, 12), [0, 4, 8, 12]);
assert.deepEqual(bars(0, 1, 4, 7, 10), [0, 4, 7, 10], "the notes before the first bar go with it");
assert.deepEqual(bars(0, 4, 8, 11, 12, 16, 20), [0, 4, 8, 12, 16, 20], "a bar divided in two is one bar");
assert.deepEqual(bars(0, 4, 8, 10, 14, 18), [0, 4, 8, 10, 14, 18], "a shorter bar is still a bar");

const steps = (...starts) => starts.map((start) => ({ start, midis: [60] }));
const phrases = splitPhrases(steps(0, 1, 2, 3, 3.5, 4, 5, 8, 9, 10, 11, 12), [0, 4, 8, 12]);
assert.deepEqual(ranges(phrases), [[0, 5], [5, 12]], "whole bars");
assert.deepEqual(ranges(splitBars(steps(0, 1, 5, 6, 7), [0, 4, 8])), [[0, 2], [2, 5]]);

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

// The newer characters are always ahead, also for a player who already had many stars.
assert.equal(new Stars(new Map()).base, 75);
assert.equal(new Stars(storage).base, 75);
const many = new Map([["stars", JSON.stringify({ a: 90, b: 30 })]]);
const manyStorage = { getItem: (key) => many.get(key) ?? null, setItem: (key, value) => many.set(key, String(value)) };
const rich = new Stars(manyStorage);
assert.equal(rich.base, 120);
rich.save(3, "Waltz", "left", "castle", "0");
assert.equal(new Stars(manyStorage).base, 120, "and the goals don't move");

const records = new Best(storage, "records");
records.save(12, "", "", "hunt", "treble-3");
records.save(9, "", "", "hunt", "treble-3");
assert.equal(new Best(storage, "records").get("", "", "hunt", "treble-3"), 12);
assert.equal(new Stars(storage).total, 5, "the records are kept apart from the stars");
console.log("OK");
