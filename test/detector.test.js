// Tests the detector with synthetic tones. Run with: node test/detector.test.js
// Takes over a minute; pass "44100" or "48000" to test only that sample rate.
import { NoteDetector, noteName, BUFFER_SIZE, MIDI_MIN, MIDI_MAX } from "../detector.js";

const RATES = process.argv[2] ? [Number(process.argv[2])] : [44100, 48000];
const FRAME_MS = 1000 / 60;

// Seeded random numbers, so results are repeatable.
let seed = 1;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const noise = () => random() + random() + random() + random() - 2; // RMS ≈ 0.58

// Adds a piano-like note to "out": 10 slightly stretched harmonics (inharmonicity),
// a 5 ms attack, a hammer knock, and faster decay for the higher harmonics.
function addNote(out, rate, { midi, start, hold, gain = 0.1, cents = 0, partial = (n) => 1 / n }) {
  const f0 = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
  const inharmonicity = 0.0002 * 2 ** ((midi - 48) / 12);
  const from = Math.round(start * rate);
  for (let n = 1; n <= 10; n++) {
    const f = n * f0 * Math.sqrt(1 + inharmonicity * n * n);
    if (f > rate / 2) break;
    const phase = random() * 2 * Math.PI;
    for (let i = from; i < out.length; i++) {
      const t = (i - from) / rate;
      const release = t > hold ? Math.exp(-(t - hold) / 0.05) : 1;
      if (release < 1e-4) break;
      const envelope = Math.min(1, t / 0.005) * Math.exp(-t * (0.5 + 0.4 * n)) * release;
      out[i] += gain * partial(n, f) * envelope * Math.sin(2 * Math.PI * f * t + phase);
    }
  }
  for (let i = from; i < Math.min(out.length, from + 0.03 * rate); i++) {
    out[i] += gain * 0.3 * noise() * Math.exp(-(i - from) / rate / 0.008);
  }
}

function render(rate, seconds, notes, noiseGain = 0.0002) {
  const out = new Float32Array(Math.round(seconds * rate));
  for (const note of notes) addNote(out, rate, note);
  for (let i = 0; i < out.length; i++) out[i] += noiseGain * noise();
  return out;
}

// Feeds the audio to the detector as the page would, at 60 frames per second.
function detect(audio, rate) {
  const detector = new NoteDetector();
  const events = [];
  for (let k = 0; ; k++) {
    const end = BUFFER_SIZE + Math.round((k * FRAME_MS * rate) / 1000);
    if (end > audio.length) return events;
    const r = detector.process(audio.subarray(end - BUFFER_SIZE, end), rate, k * FRAME_MS);
    if (r.note !== null) events.push({ midi: r.note, cents: r.cents, time: end / rate });
  }
}

const range = [];
for (let m = MIDI_MIN; m <= MIDI_MAX; m++) range.push(m);
const names = (events) => events.map((e) => noteName(e.midi).en).join(" ") || "nothing";

const scenarios = {
  "Normal piano": {},
  "Weak fundamental (-20 dB)": { partial: (n) => (n === 1 ? 0.1 : 1 / n) },
  "Bass cut (small microphone)": { partial: (n, f) => Math.min(1, (f / 400) ** 2) / n },
  "Dominant 2nd harmonic (+6 dB)": { partial: (n) => (n === 2 ? 2 : 1 / n) },
  "Detuned +15 cents": { cents: 15 },
  "Detuned -15 cents": { cents: -15 },
  "Detuned +30 cents": { cents: 30 },
  "Detuned -30 cents": { cents: -30 },
  "Soft (-43 dBFS peak)": { gain: 0.007 },
  "Background noise (SNR ≈ 20 dB)": { noiseGain: 0.012 },
  "Background noise (SNR ≈ 10 dB)": { noiseGain: 0.038 },
};

console.log("Every note from C3 to C6 held for 2 s: must be counted exactly once.\n");
for (const [name, { noiseGain, ...options }] of Object.entries(scenarios)) {
  for (const rate of RATES) {
    let ok = 0;
    let latency = 0;
    let maxCents = 0;
    const failures = [];
    for (const midi of range) {
      const audio = render(rate, 3, [{ midi, start: 0.5, hold: 2, ...options }], noiseGain);
      const events = detect(audio, rate);
      if (events.length === 1 && events[0].midi === midi) {
        ok++;
        latency += (events[0].time - 0.5) * 1000;
        maxCents = Math.max(maxCents, Math.abs(events[0].cents - (options.cents ?? 0)));
      } else {
        failures.push(`${noteName(midi).en} → ${names(events)}`);
      }
    }
    console.log(
      `${name}, ${rate} Hz: ${ok}/${range.length}` +
        (ok ? ` · mean delay ${Math.round(latency / ok)} ms · max error ${maxCents.toFixed(1)} cents` : "") +
        (failures.length ? `\n    ${failures.join("; ")}` : ""),
    );
  }
}

console.log("\nSequences:");
function sequence(name, notes, expected, seconds, noiseGain) {
  const events = detect(render(RATES[0], seconds, notes, noiseGain), RATES[0]);
  const ok = names(events) === (expected.map((m) => noteName(m).en).join(" ") || "nothing");
  console.log(`${ok ? "OK   " : "FAIL "} ${name}${ok ? "" : `: ${names(events)}`}`);
}
const every = (midis, step, hold) => midis.map((midi, i) => ({ midi, start: 0.5 + i * step, hold }));
const scale = [60, 62, 64, 65, 67, 69, 71, 72];
sequence("Silence with faint noise", [], [], 3);
sequence("Loud noise, no notes", [], [], 5, 0.05);
sequence("Legato scale C4-C5, 4 notes/s", every(scale, 0.25, 0.25), scale, 3.5);
for (const midi of [48, 60, 72, 84]) {
  const four = Array(4).fill(midi);
  const n = noteName(midi).en;
  sequence(`${n} repeated 4 times releasing the key, 2 per second`, every(four, 0.5, 0.35), four, 3.5);
  sequence(`${n} repeated 4 times barely releasing, 2 per second`, every(four, 0.5, 0.49), four, 3.5);
  sequence(`${n} held for 8 s`, every([midi], 1, 8), [midi], 9);
}
sequence("Octave jumps C4 C5 C4 C3", every([60, 72, 60, 48], 0.6, 0.55), [60, 72, 60, 48], 4);
