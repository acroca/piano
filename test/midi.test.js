// Checks how MIDI messages are read and how the score is followed with exact keys.
// Run with: node test/midi.test.js
import assert from "node:assert/strict";
import { Follower } from "../follower.js";
import { MidiInput, pressedKeys } from "../midi.js";

assert.deepEqual(pressedKeys([0x90, 60, 80]), [60]);
assert.deepEqual(pressedKeys([0x90, 60, 0]), [], "velocity 0 is a released key");
assert.deepEqual(pressedKeys([0x80, 60, 64]), []);
assert.deepEqual(pressedKeys([0x99, 36, 80]), [], "drums are ignored");
assert.deepEqual(pressedKeys([0xfe]), []);
assert.deepEqual(pressedKeys([0xc0, 5, 0x90, 60, 80, 64, 0xf8, 70, 0x80, 60, 0]), [60, 64], "joined messages");

const chord = () => new Follower([{ midis: [48, 64, 67] }, { midis: [65] }]);

let f = chord();
assert.ok(f.press([48, 64, 67], 0).clean, "a chord at once");
assert.ok(f.press([65], 0.1).done && f.finished);

f = chord();
assert.deepEqual(f.press([48], 0).missing, [64, 67]);
f.press([64], 0.3);
assert.ok(f.press([67], 0.6).clean, "a rolled chord");

f = chord();
f.press([48, 64], 0);
assert.deepEqual(f.press([67], 2).missing, [48, 64], "the notes have to be together");
const late = f.press([48, 64], 2.2);
assert.ok(late.done && !late.clean);

f = chord();
assert.deepEqual(f.press([48, 64, 67, 66], 0).wrong, [66], "an extra key spoils the chord");
assert.equal(f.index, 0);
const retry = f.press([48, 64, 67], 1);
assert.ok(retry.done && !retry.clean, "it goes on with the right keys, but not as clean");
assert.ok(f.press([65], 2).clean);

f = chord();
assert.ok(f.press([36, 48, 76, 67], 0).done, "other octaves are accepted");
f.anyOctave = false;
assert.deepEqual(f.press([77], 1).wrong, [77], "unless they are not wanted");

f = new Follower([{ midis: [60] }, { midis: [60] }]);
f.press([60], 0);
assert.ok(f.press([60], 0.12).done, "fast repeated notes count");

// A keyboard next to the virtual port of iPadOS.
const network = { name: "Network Session 1", state: "connected" };
const casio = { name: "CASIO USB-MIDI", state: "connected" };
const access = { inputs: new Map([["a", network]]) };
const received = [];
let changes = 0;
const input = new MidiInput(access, (keys) => received.push(keys), () => changes++);
assert.equal(input.keyboard, null);
access.inputs.set("b", casio);
access.onstatechange();
assert.equal(input.keyboard, "CASIO USB-MIDI");
assert.equal(changes, 1);
casio.onmidimessage({ data: [0x90, 60, 80] });
casio.onmidimessage({ data: [0x90, 64, 80] });
await new Promise((resolve) => setTimeout(resolve, 80));
casio.onmidimessage({ data: [0x90, 67, 80] });
await new Promise((resolve) => setTimeout(resolve, 80));
assert.deepEqual(received, [[60, 64], [67]], "keys pressed together arrive together");
casio.state = "disconnected";
assert.equal(input.keyboard, null);
network.onmidimessage({ data: [0x90, 60, 80] });
assert.equal(input.keyboard, "Network Session 1", "a port that sends keys is a keyboard");
await new Promise((resolve) => setTimeout(resolve, 80));
console.log("OK");
