// Follows the score: decides, attack by attack, whether the player struck the notes of the
// current step, and stays there until they do. Attacks come from the microphone, as estimated
// strengths, or from a MIDI keyboard, as the exact keys.

const HEARD = 0.2; // strength, relative to the loudest note of the attack, to accept a note
const HEARD_LOW = 0.33; // same, for a note below LOW: the thump of the keys can look like a soft one
const LOW = 48; // C3
const HEARD_HARMONIC = 0.05; // same, for a note hidden among the harmonics of another one that was struck
const WRONG = 0.3; // same, for a note that is not in the score to spoil the step
const PIANO = 0; // piano likeness needed to accept an attack...
const PIANO_WRONG = 1.5; // ...and to tell the player that it was wrong
export const TOGETHER_S = 0.7; // the notes of one step must all start within this time
const ECHO_S = 0.6; // a note heard again, weaker, soon after its attack is the same key still sounding
const ECHO_LEVEL = 0.75; // how strong that echo can be at first; it fades to 0 over ECHO_S
const ECHO_LEVEL_IN_ATTACK = 0.3; // same, when other notes prove that there is a new attack
const KEY_REPEAT_S = 0.15; // nobody strikes the same key again this soon
const FAINT = 0.1; // attacks this much weaker than the recent ones are ignored
const SOUNDING_S = 1.5; // the harmonics of notes this recent are not reported as wrong notes
const PLAYED_MAX = 4; // attacks remembered to find out where a lost player is
const PLAYED_S = 6; // longer pauses between attacks start a new memory
const HARMONICS = [12, 19, 24, 28, 31, 34, 36]; // semitones above the played note

const isHarmonicOf = (midi, others) => others.some((m) => HARMONICS.includes(midi - m));

export class Follower {
  anyOctave = true; // accept the right note in any octave

  // steps: [{ midis: [60, 64] }], in playing order.
  constructor(steps) {
    this.steps = steps;
    this.goTo(0);
  }

  get finished() {
    return this.index >= this.steps.length;
  }

  goTo(index) {
    this.played = []; // the last attacks: [{ keys, exact, time, wrong }]
    this.#moveTo(index);
  }

  #moveTo(index) {
    this.index = index;
    this.heard = new Map(); // expected midi → time
    this.clean = true; // no mistakes in this step yet
    this.recent = new Map(); // midi → { time, strength } of its last attack
  }

  // Whether striking "midi" is a right way to play the expected note.
  #matches(midi, expected, octaves = 2) {
    const distance = Math.abs(midi - expected);
    return distance === 0 || (this.anyOctave && distance % 12 === 0 && distance <= 12 * octaves);
  }

  #isExpected(midi) {
    return !this.finished && this.steps[this.index].midis.some((expected) => this.#matches(midi, expected));
  }

  // The keys that are right to strike now.
  expected() {
    const keys = new Set();
    for (let midi = 21; midi <= 108; midi++) if (this.#isExpected(midi)) keys.add(midi);
    return keys;
  }

  // Exact keys pressed at once on a MIDI keyboard. Returns the same as handle().
  press(midis, time) {
    if (this.finished) return null;
    this.#forgetOld(time);
    this.#remember(midis, true, time);
    for (const expected of this.steps[this.index].midis) {
      if (midis.some((midi) => this.#matches(midi, expected))) this.heard.set(expected, time);
    }
    return this.#conclude(midis.filter((midi) => !this.#isExpected(midi)));
  }

  // An attack heard by the microphone.
  // Returns { index, heard, missing, wrong, done, clean } or null if the attack is ignored.
  handle({ time, strengths, piano }) {
    if (this.finished || piano < PIANO) return null;
    const total = Math.max(...strengths.values());
    const fresh = this.#fresh(time, strengths, total);
    if (!fresh.size) return null;

    this.#forgetOld(time);
    const struck = [...fresh].filter(([midi, s]) => s >= (midi < LOW ? HEARD_LOW : HEARD) * total).map(([midi]) => midi);
    this.#remember(struck, false, time);
    // A note hidden among harmonics counts only if no other key explains the sound better.
    const strays = [...fresh].filter(([midi]) => !this.#isExpected(midi) && !isHarmonicOf(midi, struck)).map(([, s]) => s);
    const hiddenLevel = Math.max(HEARD_HARMONIC * total, ...strays);
    const isHeard = (expected) =>
      struck.some((midi) => this.#matches(midi, expected)) ||
      [...fresh].some(([midi, s]) => s >= hiddenLevel && this.#matches(midi, expected, 1) && isHarmonicOf(midi, struck));
    const { midis } = this.steps[this.index];
    for (const expected of midis) if (isHeard(expected)) this.heard.set(expected, time);

    const sounding = [...struck, ...[...this.recent].filter(([, r]) => time - r.time < SOUNDING_S).map(([m]) => m)];
    const wrong = [...fresh]
      .filter(([midi, s]) => s >= (midi < LOW ? HEARD_LOW : WRONG) * total && !this.#isExpected(midi) && !isHarmonicOf(midi, sounding))
      .map(([midi]) => midi);
    return this.#conclude(wrong, piano >= PIANO_WRONG);
  }

  // Remembers an attack. "exact" is false for the microphone, which also hears harmonics.
  #remember(keys, exact, time) {
    const last = this.played.at(-1);
    if (last && time - last.time > PLAYED_S) this.played = [];
    if (last && time - last.time < KEY_REPEAT_S) last.keys = [...new Set([...last.keys, ...keys])];
    else this.played.push({ keys, exact, time });
    this.played = this.played.slice(-PLAYED_MAX);
  }

  // Whether an attack sounds like a step: all its notes and nothing else. The microphone can miss
  // some of them, so half is enough there.
  #soundsLike({ keys, exact }, { midis }) {
    const right = keys.filter((key) => midis.some((midi) => this.#matches(key, midi)));
    const heard = midis.filter((midi) => right.some((key) => this.#matches(key, midi)));
    const rest = keys.filter((key) => !right.includes(key));
    return heard.length >= midis.length * (exact ? 1 : 0.5) && rest.every((key) => !exact && isHarmonicOf(key, right));
  }

  // Whether some attacks sound like the steps from one on. One key repeated is not enough.
  #soundLike(attacks, from) {
    const steps = this.steps.slice(from, from + attacks.length);
    const varied = steps.some(({ midis }) => midis.join() !== steps[0].midis.join());
    return varied && steps.length === attacks.length && attacks.every((attack, i) => this.#soundsLike(attack, steps[i]));
  }

  // Moves to the beginning if a player who was lost has started again. Some of the first notes can
  // be right in the old place too, so this has to be tried after every attack. Returns whether it
  // has moved.
  findStart() {
    for (let count = this.played.length; count > 2; count--) {
      const attacks = this.played.slice(-count);
      if (!attacks.some(({ wrong }) => wrong) || !this.#soundLike(attacks, 0)) continue;
      if (this.index === count) return false;
      this.#moveTo(count);
      return true;
    }
    return false;
  }

  // Whether the last attacks may be the first ones of a player who starts again.
  get mayBeStarting() {
    return [1, 2].some((count) => {
      const attacks = this.played.slice(-count);
      return attacks.length === count && attacks.every((attack, i) => this.steps[i] && this.#soundsLike(attack, this.steps[i]));
    });
  }

  // Finds out where a player who is lost has gone on playing, from the last attacks: back at some
  // step from "from" on, or right after the step that went wrong, up to "to". It never leaves out
  // other steps. Returns whether it has moved after the ones that were played.
  findPlayer(from, to) {
    for (let count = this.played.length; count >= 2; count--) {
      const attacks = this.played.slice(-count);
      const places = [];
      const afterMistake = this.index + 1;
      // Two attacks are enough only if they are exact and go on after the wrong one.
      if (count === 2 && !attacks.every(({ exact }) => exact)) return false;
      const first = count === 2 ? afterMistake : from;
      for (let next = first + count; next <= Math.min(to, afterMistake + count); next++) {
        if (this.#soundLike(attacks, next - count)) places.push(next);
      }
      if (!places.length) continue;
      const distance = (place) => Math.abs(place - this.index);
      const place = places.reduce((best, p) => (distance(p) < distance(best) ? p : best));
      if (place === this.index) return false;
      this.#moveTo(place);
      return true;
    }
    return false;
  }

  // Drops the notes of this step that were struck too long ago to be together with a new one.
  #forgetOld(time) {
    for (const [midi, when] of this.heard) {
      if (time - when <= TOGETHER_S) continue;
      this.heard.delete(midi);
      this.clean = false; // an incomplete attempt
    }
  }

  // Moves on if the step is complete. "sure" tells whether the wrong notes can be reported.
  #conclude(wrong, sure = true) {
    const { midis } = this.steps[this.index];
    const missing = midis.filter((m) => !this.heard.has(m));
    const result = { index: this.index, heard: [...this.heard.keys()], missing, wrong, done: !missing.length && !wrong.length };

    if (wrong.length) {
      this.played.at(-1).wrong = true;
      this.heard = new Map(); // the whole step has to be played again
      if (!sure) return null;
      this.clean = false;
    } else if (result.done) {
      result.clean = this.clean;
      this.index++;
      this.heard = new Map();
      this.clean = true;
    } else if (!result.heard.length) {
      return null; // nothing recognizable
    }
    return result;
  }

  // The notes of an attack, without the ones that are only echoes of an earlier attack.
  // Empty if nothing important is left.
  #fresh(time, strengths, total) {
    const loudest = Math.max(0, ...[...this.recent.values()].filter((r) => time - r.time < 2).map((r) => r.strength));
    if (total < FAINT * loudest) return new Map();
    const without = (level) =>
      new Map(
        [...strengths].filter(([midi, strength]) => {
          const last = this.recent.get(midi);
          const age = last ? time - last.time : Infinity;
          return age >= ECHO_S || (age >= KEY_REPEAT_S && strength > last.strength * level * (1 - age / ECHO_S));
        }),
      );
    const fresh = without(ECHO_LEVEL);
    if (Math.max(0, ...fresh.values()) < HEARD * total) return new Map();
    // It is a new attack, so an expected note needs less to count as struck again.
    for (const [midi, strength] of without(ECHO_LEVEL_IN_ATTACK)) if (this.#isExpected(midi)) fresh.set(midi, strength);
    for (const [midi, strength] of fresh) if (strength >= HEARD * total) this.recent.set(midi, { time, strength });
    return fresh;
  }
}
