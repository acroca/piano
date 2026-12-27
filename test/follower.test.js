// Plays "Ode to Joy" with synthetic piano notes and checks that the score is followed.
// Run with: node test/follower.test.js
import assert from "node:assert/strict";
import { ChordListener, HISTORY_SIZE } from "../listener.js";
import { Follower } from "../follower.js";

const BEAT_S = 0.6;
const C = [48, 52, 55];
const G = [47, 55];
// [beats, notes]
const SONG = [
  [1, [64, ...C]], [1, [64]], [1, [65]], [1, [67]],
  [1, [67, ...G]], [1, [65]], [1, [64]], [1, [62]],
  [1, [60, ...C]], [1, [60]], [1, [62]], [1, [64]],
  [1.5, [64, 48, 55]], [0.5, [62]], [2, [62, ...G]],
];

// Seeded random numbers, so results are repeatable.
let seed = 1;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const noise = () => random() + random() + random() + random() - 2;

// Ten slightly stretched harmonics that decay at different speeds, plus a hammer knock.
function addNote(out, rate, midi, start, hold) {
  const f0 = 440 * 2 ** ((midi - 69) / 12);
  const from = Math.round(start * rate);
  for (let n = 1; n <= 10; n++) {
    const f = n * f0 * Math.sqrt(1 + 0.0003 * n * n);
    const phase = random() * 2 * Math.PI;
    for (let i = from; i < out.length; i++) {
      const t = (i - from) / rate;
      const release = t > hold ? Math.exp(-(t - hold) / 0.05) : 1;
      if (release < 1e-4) break;
      const envelope = Math.min(1, t / 0.005) * Math.exp(-t * (0.5 + 0.4 * n)) * release;
      out[i] += (0.1 / n ** 1.3) * envelope * Math.sin(2 * Math.PI * f * t + phase);
    }
  }
  for (let i = from; i < from + 0.03 * rate; i++) out[i] += 0.03 * noise() * Math.exp(-(i - from) / rate / 0.008);
}

// Plays the song, with some steps replaced by other notes, and returns what the follower said.
function play(rate, replaced = {}, anyOctave = true) {
  seed = 1;
  const seconds = SONG.reduce((sum, [beats]) => sum + beats * BEAT_S, 1.5);
  const audio = new Float32Array(HISTORY_SIZE + Math.round(seconds * rate));
  let time = HISTORY_SIZE / rate + 0.5;
  SONG.forEach(([beats, midis], i) => {
    for (const midi of replaced[i] ?? midis) addNote(audio, rate, midi, time + 0.02 * random(), beats * BEAT_S * 0.9);
    time += beats * BEAT_S;
  });
  for (let i = 0; i < audio.length; i++) audio[i] += 0.0005 * noise();

  const listener = new ChordListener(rate);
  const follower = new Follower(SONG.map(([, midis]) => ({ midis })));
  follower.anyOctave = anyOctave;
  const results = [];
  const frame = Math.round(rate / 60);
  for (let end = HISTORY_SIZE; end <= audio.length; end += frame) {
    listener.feed(audio.subarray(end - HISTORY_SIZE, end), end, () => follower.expected(), (attack) => {
      const result = follower.handle(attack);
      if (result) results.push(result);
    });
  }
  return { follower, results };
}

for (const rate of [44100, 48000]) {
  const right = play(rate);
  assert.ok(right.follower.finished, `${rate} Hz: the whole song is followed`);
  assert.ok(right.results.every((r) => r.done && r.clean), `${rate} Hz: without mistakes`);

  const omitted = play(rate, { 4: [67, 55] }); // no B2
  assert.equal(omitted.results[4].done, false, `${rate} Hz: a missing note stops the song`);
  assert.ok(omitted.results[4].missing.includes(47));

  const wrong = play(rate, { 2: [66] }); // F sharp instead of F
  assert.equal(wrong.results[2].done, false, `${rate} Hz: a wrong note stops the song`);
  assert.deepEqual(wrong.results[2].wrong, [66]);

  const corrected = play(rate, { 2: [66], 3: [65], 4: [67] }); // F sharp, then the right F, then G
  const [mistake, retry, next] = corrected.results.slice(2);
  assert.ok(!mistake.done && retry.index === 2 && retry.done && !retry.clean, `${rate} Hz: waits for the right note`);
  assert.ok(next.index === 3 && next.done);

  const octaves = play(rate, { 0: [52, 36, 40, 43], 2: [53], 4: [79, 59, 67] });
  assert.ok(octaves.follower.finished, `${rate} Hz: other octaves are accepted`);
  const exact = play(rate, { 2: [53] }, false);
  assert.equal(exact.results.find((r) => r.index === 2).done, false, `${rate} Hz: unless they are not wanted`);

  // A voice gliding around C4, four syllables per second.
  const voice = new Float32Array(HISTORY_SIZE + rate * 8);
  let phase = 0;
  for (let i = 0; i < rate * 8; i++) {
    const t = i / rate;
    phase += (2 * Math.PI * 262 * 2 ** (Math.sin(2 * Math.PI * 1.7 * t) / 4)) / rate;
    const loudness = 0.1 * Math.max(0, Math.sin(2 * Math.PI * 2 * t)) ** 0.5;
    for (let n = 1; n <= 10; n++) voice[HISTORY_SIZE + i] += (loudness * Math.sin(n * phase)) / n;
  }
  const talk = new ChordListener(rate);
  const patient = new Follower([{ midis: [60] }]);
  for (let end = HISTORY_SIZE; end <= voice.length; end += 735) {
    talk.feed(voice.subarray(end - HISTORY_SIZE, end), end, () => patient.expected(), (attack) => patient.handle(attack));
  }
  assert.equal(patient.index, 0, `${rate} Hz: a voice is not taken for a piano`);

  const silence = new ChordListener(rate);
  const hiss = Float32Array.from({ length: HISTORY_SIZE * 4 }, () => 0.02 * noise());
  const idle = new Follower([{ midis: [60] }]);
  for (let end = HISTORY_SIZE; end <= hiss.length; end += 735) {
    silence.feed(hiss.subarray(end - HISTORY_SIZE, end), end, () => idle.expected(), (attack) => idle.handle(attack));
  }
  assert.equal(idle.index, 0, `${rate} Hz: noise is not taken for notes`);
}
console.log("OK");
