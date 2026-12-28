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
    if (result?.wrong.length) follower.findPlayer(0, steps.length);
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
assert.equal(play([[61], [48, 64], [65]], 4, chords), 2, "with two hands");
assert.equal(play([[61], [48, 66], [47, 68]], 4, chords), 4, "a chord with other notes is not the step");
console.log("OK");
