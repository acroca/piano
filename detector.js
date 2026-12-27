// Note detection, free of UI and microphone code so it can be tested with synthetic audio.
import { PitchDetector } from "./lib/pitchy.js";

export const BUFFER_SIZE = 4096;
export const MIDI_MIN = 48; // C3
export const MIDI_MAX = 84; // C6

const STABLE_MS = 80; // how long a note must hold to be accepted
const LEVEL_SAMPLES = 1024; // level is measured on the newest samples only, so attacks show up
const ATTACK_DB = 3; // level rise that counts as an attack...
const ATTACK_WINDOW_MS = 100; // ...relative to the minimum over this window
const ATTACK_GAP_MS = 120; // minimum time between two attacks
const SILENCE_MS = 300; // silence after which the last note is forgotten
const SAME_KEY_SEMITONES = 0.8; // an out-of-tune string can waver between two semitones
const HARMONIC_INTERVALS = [12, 19, 24]; // octave, octave + fifth, two octaves

const NAMES_ES = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
const NAMES_EN = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

export function noteName(midi) {
  const octave = Math.floor(midi / 12) - 1;
  return { es: NAMES_ES[midi % 12] + octave, en: NAMES_EN[midi % 12] + octave };
}

export class NoteDetector {
  minLevel = -50; // dBFS
  minClarity = 0.9; // 0 to 1

  #pitch = PitchDetector.forFloat32Array(BUFFER_SIZE);
  #levels = []; // recent levels: { time, level }
  #rising = false;
  #attackTime = -Infinity;
  #armed = false; // an attack has not been matched to a note yet
  #candidate = null; // { midi, since }
  #lastNote = null;
  #lastSoundTime = -Infinity;

  // samples: the latest 4096 samples. time: milliseconds.
  // "note" is the MIDI number only on the frame where the note is accepted.
  process(samples, sampleRate, time) {
    const level = levelDb(samples);
    const attack = this.#detectAttack(level, time);
    const result = { level, valid: false, freq: 0, clarity: 0, midi: null, cents: 0, note: null };

    if (level >= this.minLevel) {
      this.#lastSoundTime = time;
      const [freq, clarity] = this.#pitch.findPitch(samples, sampleRate);
      const exact = 69 + 12 * Math.log2(freq / 440);
      const midi = Math.round(exact);
      if (midi >= MIDI_MIN && midi <= MIDI_MAX) {
        const valid = clarity >= this.minClarity;
        Object.assign(result, { valid, freq, clarity, midi, cents: (exact - midi) * 100 });
      }
    } else if (time - this.#lastSoundTime >= SILENCE_MS) {
      this.#lastNote = null;
    }

    if (!result.valid) {
      this.#candidate = null;
    } else if (attack || this.#candidate?.midi !== result.midi) {
      this.#candidate = { midi: result.midi, since: time };
    } else if (time - this.#candidate.since >= STABLE_MS && this.#isNew(result)) {
      result.note = result.midi;
      this.#lastNote = result.midi;
      this.#armed = false;
    }
    return result;
  }

  // Without a new attack, the same note is not counted again (even if its pitch wavers a
  // little), nor is a jump to one of its harmonics: it is the same string, not another key.
  #isNew({ midi, cents }) {
    if (this.#armed || this.#lastNote === null) return true;
    if (Math.abs(midi + cents / 100 - this.#lastNote) < SAME_KEY_SEMITONES) return false;
    return !HARMONIC_INTERVALS.includes(Math.abs(midi - this.#lastNote));
  }

  #detectAttack(level, time) {
    this.#levels.push({ time, level });
    while (this.#levels[0].time < time - ATTACK_WINDOW_MS) this.#levels.shift();
    const lowest = Math.min(...this.#levels.map((l) => l.level));
    const rising = level >= this.minLevel && level - lowest >= ATTACK_DB;
    const attack = rising && !this.#rising && time - this.#attackTime >= ATTACK_GAP_MS;
    this.#rising = rising;
    if (attack) {
      this.#attackTime = time;
      this.#armed = true;
    }
    return attack;
  }
}

function levelDb(samples) {
  let sum = 0;
  for (let i = samples.length - LEVEL_SAMPLES; i < samples.length; i++) sum += samples[i] ** 2;
  return Math.max(-100, 10 * Math.log10(sum / LEVEL_SAMPLES));
}
