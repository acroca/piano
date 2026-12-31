// Checks that the follower finds a player who has lost the place. Run with: node test/recovery.test.js
import assert from "node:assert/strict";
import { Follower } from "../follower.js";

//             0   1   2   3 | 4   5   6   7 | 8   9   10  11
const SONG = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64];

// Plays keys from a step on, looking for the player after every wrong one. Returns the last place.
function play(keys, from = 0, steps = SONG.map((midi) => ({ midis: [midi] }))) {
  const follower = new Follower(steps);
  follower.goTo(from);
  keys.forEach((key, i) => {
    const result = follower.press([key].flat(), i);
    if (!follower.findStart() && result?.wrong.length) follower.findPlayer(Math.max(0, follower.index - 4), steps.length);
  });
  return follower.index;
}

assert.equal(play([64, 64, 65, 67]), 4);
assert.equal(play([66, 65, 64], 4), 7, "goes on after a wrong key");
assert.equal(play([61, 64, 64, 65, 67], 6), 4, "goes back to the beginning");
assert.equal(play([67, 60, 60], 6), 6, "two equal keys are not enough");
assert.equal(play([61, 63, 66, 68], 5), 5, "random keys don't move it");
const twice = [60, 62, 64, 65, 60, 62, 67, 69].map((midi) => ({ midis: [midi] }));
assert.equal(play([60, 62], 7, twice), 7, "a doubtful place is not chosen");
assert.equal(play([60, 62, 64], 7, twice), 3, "until another key makes it clear");

const chords = [[48, 64], [65], [47, 67], [65], [48, 64], [62]].map((midis) => ({ midis }));
assert.equal(play([[61], [48, 64], [65], [47, 67]], 4, chords), 3, "with two hands");
assert.equal(play([[61], [48, 66], [47, 68]], 4, chords), 4, "a chord with other notes is not the step");
// The first bars of the waltz. The left hand repeats B3 and D4 all the time.
const G = 55;
const BD = [59, 62];
const waltz = [[71], [72], [74, G], BD, [76], [74, ...BD], [74, G], BD, [76], [74, ...BD], [74, G], BD, [79, ...BD], [83, G], BD, BD]
  .map((midis) => ({ midis }));
assert.equal(play([BD, BD], 8, waltz), 8, "repeating the left hand doesn't skip a part");
assert.equal(play([BD, [79, ...BD]], 8, waltz), 8, "nor does playing a later part");
assert.equal(play([[77], [74, ...BD], [74, G]], 8, waltz), 11, "but it goes on after one wrong key");
assert.equal(play([[77], [74, G], BD], 8, waltz), 8, "two attacks are not enough to go back");
assert.equal(play([[77], [74, G], BD, [76]], 8, waltz), 9, "three are");

// Starting again from the beginning works wherever the player got lost.
for (let lostAt = 3; lostAt < waltz.length; lostAt++) {
  const keys = waltz.slice(0, 9).map(({ midis }) => midis);
  for (let count = 3; count <= keys.length; count++) {
    assert.equal(play(keys.slice(0, count), lostAt, waltz), count, `from step ${lostAt}, after ${count} steps`);
  }
}
const twoVerses = [...SONG, ...SONG].map((midi) => ({ midis: [midi] }));
assert.equal(play([64, 64, 65, 67], 15, twoVerses), 4, "the beginning is preferred to a passage like it");

// The jumps: a wrong key goes back to the start of the bar, and the next keys are ignored for a while.
function fall(index, barStart, ignored, keys) {
  const follower = new Follower(twoVerses);
  follower.goTo(index);
  follower.press([61], 0);
  follower.returnTo(barStart);
  let time = 0;
  for (const key of ignored) {
    follower.ignore([key], (time += 0.4));
    follower.findStart(barStart, 0);
  }
  for (const key of keys) {
    follower.press([key], ++time);
    follower.findStart(barStart, 0);
  }
  return follower.index;
}
assert.equal(fall(14, 12, [], [64, 64, 65]), 15, "plays the bar again");
assert.equal(fall(14, 12, [64], [64, 65]), 15, "the first key came too early, in a bar like the beginning");
assert.equal(fall(6, 4, [65], [67, 65, 64]), 7, "an ignored key changes nothing");
assert.equal(fall(10, 8, [64, 64, 65], [67]), 4, "starts the song again");
console.log("OK");
