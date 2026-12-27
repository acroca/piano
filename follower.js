// Follows the score: decides, attack by attack, whether the player struck the notes of the
// current step, and waits there until they do.

const HEARD = 0.2; // strength, relative to the loudest note of the attack, to accept a note
const HEARD_HARMONIC = 0.03; // same, for a note hidden among the harmonics of a lower one
const WRONG = 0.35; // same, to report a note that is not in the score
const TOGETHER_S = 0.7; // the notes of one step must all start within this time
const ECHO_S = 0.6; // a note heard again, weaker, soon after its attack is the same key still sounding
const ECHO_LEVEL = 0.75; // how strong that echo can be at first; it fades to 0 over ECHO_S
const ECHO_LEVEL_IN_ATTACK = 0.3; // same, when other notes prove that there is a new attack
const KEY_REPEAT_S = 0.15; // nobody strikes the same key again this soon
const FAINT = 0.1; // attacks this much weaker than the recent ones are ignored
const SOUNDING_S = 1.5; // the harmonics of notes this recent are not reported as wrong notes
const HARMONICS = [12, 19, 24, 28, 31, 34, 36]; // semitones above the played note

export class Follower {
  // steps: [{ midis: [60, 64] }], in playing order.
  constructor(steps) {
    this.steps = steps;
    this.goTo(0);
  }

  get finished() {
    return this.index >= this.steps.length;
  }

  goTo(index) {
    this.index = index;
    this.heard = new Map(); // midi → time
    this.clean = true; // no mistakes in this step yet
    this.doubtful = null; // time of an attempt where only notes hidden by harmonics were missing
    this.recent = new Map(); // midi → { time, strength } of its last attack
  }

  expected() {
    return new Set(this.finished ? [] : this.steps[this.index].midis);
  }

  // Returns { index, heard, missing, wrong, done, clean } or null if the attack is ignored.
  handle({ time, strengths }) {
    if (this.finished) return null;
    const total = Math.max(...strengths.values());
    if (this.#isNoise(strengths, total)) return null;
    const fresh = this.#fresh(time, strengths, total);
    if (!fresh.size) return null;

    const midis = this.steps[this.index].midis;
    const isHarmonicOf = (midi, others) => others.some((m) => HARMONICS.includes(midi - m));
    const sounding = [...midis, ...[...this.recent].filter(([, r]) => time - r.time < SOUNDING_S).map(([m]) => m)];
    for (const [midi, when] of this.heard) {
      if (time - when <= TOGETHER_S) continue;
      this.heard.delete(midi);
      this.clean = false; // an incomplete attempt
    }
    for (const midi of midis) {
      if (fresh.get(midi) >= total * (isHarmonicOf(midi, midis) ? HEARD_HARMONIC : HEARD)) this.heard.set(midi, time);
    }
    let missing = midis.filter((m) => !this.heard.has(m));
    const wrong = [...fresh]
      .filter(([midi, s]) => s >= WRONG * total && !midis.includes(midi) && !isHarmonicOf(midi, sounding))
      .map(([midi]) => midi);

    // Some notes can't be told apart from the harmonics of a lower one. Don't block the player:
    // if they are the only ones missing twice in a row, trust the second attempt.
    if (missing.length && !wrong.length && missing.every((m) => isHarmonicOf(m, midis))) {
      if (this.doubtful !== null && time - this.doubtful > ECHO_S) missing = [];
      else this.doubtful ??= time;
    }

    if (wrong.length) this.clean = false;
    const result = { index: this.index, heard: [...this.heard.keys()], missing, wrong, done: !missing.length && !wrong.length };
    if (!result.done && !result.heard.length && !wrong.length) return null; // nothing recognizable
    if (result.done) {
      result.clean = this.clean;
      this.index++;
      this.heard = new Map();
      this.clean = true;
      this.doubtful = null;
    }
    return result;
  }

  // Noise spreads over many notes; a chord concentrates on a few.
  #isNoise(strengths, loudest) {
    let all = 0;
    let expected = 0;
    for (const [midi, strength] of strengths) {
      all += strength;
      if (this.steps[this.index].midis.includes(midi)) expected += strength;
    }
    return loudest < 0.12 * all && expected < 0.4 * all;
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
    const { midis } = this.steps[this.index];
    for (const [midi, strength] of without(ECHO_LEVEL_IN_ATTACK)) if (midis.includes(midi)) fresh.set(midi, strength);
    for (const [midi, strength] of fresh) if (strength >= HEARD * total) this.recent.set(midi, { time, strength });
    return fresh;
  }
}
