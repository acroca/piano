// Follows the score: decides, attack by attack, whether the player struck the notes of the
// current step, and stays there until they do. An attack is the keys pressed at once on a MIDI
// keyboard.

export const TOGETHER_S = 0.7; // the notes of one step must all start within this time
const KEY_REPEAT_S = 0.15; // keys pressed this close together are remembered as one attack
const PLAYED_MAX = 4; // attacks remembered to find out where a lost player is
const PLAYED_S = 6; // longer pauses between attacks start a new memory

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
    this.played = []; // the last attacks: [{ keys, time, wrong }]
    this.#moveTo(index);
  }

  // Goes back to a step after a mistake, without forgetting the last attacks.
  returnTo(index) {
    this.#moveTo(index);
  }

  // Leaves the current step without playing it.
  passBy() {
    this.#moveTo(this.index + 1);
  }

  // Keys that don't count, but may help to find out where the player is.
  ignore(midis, time) {
    this.#remember(midis, time);
    this.played.at(-1).wrong = true;
  }

  #moveTo(index) {
    this.index = index;
    this.heard = new Map(); // expected midi → time
    this.clean = true; // no mistakes in this step yet
  }

  // Whether striking "midi" is a right way to play the expected note.
  matches(midi, expected) {
    const distance = Math.abs(midi - expected);
    return distance === 0 || (this.anyOctave && distance % 12 === 0 && distance <= 24);
  }

  #isExpected(midi) {
    return !this.finished && this.steps[this.index].midis.some((expected) => this.matches(midi, expected));
  }

  // Keys pressed at once. Returns { index, heard, missing, wrong, done, clean }, or null if there
  // is nothing to say.
  press(midis, time) {
    if (this.finished) return null;
    this.#forgetOld(time);
    this.#remember(midis, time);
    for (const expected of this.steps[this.index].midis) {
      if (midis.some((midi) => this.matches(midi, expected))) this.heard.set(expected, time);
    }
    return this.#conclude(midis.filter((midi) => !this.#isExpected(midi)));
  }

  #remember(keys, time) {
    const last = this.played.at(-1);
    if (last && time - last.time > PLAYED_S) this.played = [];
    if (last && time - last.time < KEY_REPEAT_S) last.keys = [...new Set([...last.keys, ...keys])];
    else this.played.push({ keys, time });
    this.played = this.played.slice(-PLAYED_MAX);
  }

  // Whether an attack sounds like a step: all its notes and nothing else.
  #soundsLike({ keys }, { midis }) {
    return (
      midis.every((midi) => keys.some((key) => this.matches(key, midi))) &&
      keys.every((key) => midis.some((midi) => this.matches(key, midi)))
    );
  }

  // Whether some attacks sound like the steps from one on. One key repeated is not enough.
  #soundLike(attacks, from) {
    const steps = this.steps.slice(from, from + attacks.length);
    const varied = steps.some(({ midis }) => midis.join() !== steps[0].midis.join());
    return varied && steps.length === attacks.length && attacks.every((attack, i) => this.#soundsLike(attack, steps[i]));
  }

  // Moves to a step where a player who was lost may have started again: the beginning, or the
  // first of "starts" that fits. Some of the first notes can
  // be right in the old place too, so this has to be tried after every attack. Returns whether it
  // has moved.
  findStart(...starts) {
    if (!starts.length) starts = [0];
    for (let count = this.played.length; count > 2; count--) {
      const attacks = this.played.slice(-count);
      if (!attacks.some(({ wrong }) => wrong)) continue;
      const start = starts.find((from) => this.#soundLike(attacks, from));
      if (start === undefined) continue;
      if (this.index === start + count) return false;
      this.#moveTo(start + count);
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
      // Two attacks are enough only to go on after the wrong one.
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

  // Moves on if the step is complete.
  #conclude(wrong) {
    const { midis } = this.steps[this.index];
    const missing = midis.filter((m) => !this.heard.has(m));
    const result = { index: this.index, heard: [...this.heard.keys()], missing, wrong, done: !missing.length && !wrong.length };

    if (wrong.length) {
      this.played.at(-1).wrong = true;
      this.heard = new Map(); // the whole step has to be played again
      this.clean = false;
    } else if (result.done) {
      result.clean = this.clean;
      this.index++;
      this.heard = new Map();
      this.clean = true;
    } else if (!result.heard.length) {
      return null; // no keys
    }
    return result;
  }
}
