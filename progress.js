// The levels of a song in the game, the stars they earn and where they are kept. Free of UI code.
const KEY = "stars";
const BASE_KEY = "stars-base";
const FIRST_GOALS = 75; // the stars that unlock the last of the first characters
const LEVEL_BARS = 4;
const PHRASE_STEPS = 3; // the boss plays whole bars until there are at least these steps
const MIN_STEPS = 4; // shorter pieces join the level before them
const GOOD = 0.7; // part of the steps played right the first time that earns two stars...
const GREAT = 0.9; // ...and three
const ENOUGH = 0.5; // part of the steps that has to be played, not skipped, to earn any star

// Where the bars start, in beats. measures: [{ start, number }], in playing order. The score also
// counts as measures the notes before the first bar, which are joined to it here, and the two
// parts of a bar divided by a repeat sign.
export function barStarts(measures) {
  const lengths = measures.map(({ start }, i) => (measures[i + 1]?.start ?? Infinity) - start);
  const count = (length) => lengths.filter((l) => l === length).length;
  const usual = lengths.reduce((best, length) => (length < Infinity && count(length) > count(best) ? length : best), lengths[0]);
  const starts = [];
  let joined = false; // whether this measure continues the one before
  measures.forEach(({ start }, i) => {
    if (!joined) starts.push(start);
    joined = !joined && lengths[i] < usual && (i === 0 || lengths[i] + lengths[i + 1] <= usual);
  });
  return starts;
}

// Groups the steps by bar: [{ start, from, to }], where from and to are indexes of steps. Bars
// where no step starts are left out.
export function splitBars(steps, bars) {
  return bars
    .map((start, i) => {
      const end = bars[i + 1] ?? Infinity;
      const from = steps.findIndex((step) => step.start >= start && step.start < end);
      return { start, from, to: steps.findLastIndex((step) => step.start < end) + 1 };
    })
    .filter(({ from }) => from >= 0);
}

// Cuts the steps of a level into short phrases of whole bars: [{ from, to }].
export function splitPhrases(steps, bars) {
  const phrases = [];
  const isShort = (phrase) => phrase && phrase.to - phrase.from < PHRASE_STEPS;
  for (const { from, to } of splitBars(steps, bars)) {
    if (isShort(phrases.at(-1))) phrases.at(-1).to = to;
    else phrases.push({ from, to });
  }
  if (phrases.length > 1 && isShort(phrases.at(-1))) phrases.at(-2).to = phrases.pop().to;
  return phrases;
}

// Cuts the steps into levels of a few bars, plus one with the whole song. A repeated passage
// makes only one level. bars: what barStarts returns.
// Returns [{ id, name, from, to, whole }], where from and to are indexes of steps.
export function splitLevels(steps, bars) {
  const pieces = [];
  for (let i = 0; i < bars.length; i += LEVEL_BARS) {
    const start = bars[i];
    const end = bars[i + LEVEL_BARS] ?? Infinity;
    const inside = steps.map((step, i) => ({ step, i })).filter(({ step }) => step.start >= start && step.start < end);
    if (!inside.length) continue;
    const piece = { id: String(start), from: inside[0].i, to: inside.at(-1).i + 1 };
    if (pieces.length && piece.to - piece.from < MIN_STEPS) pieces.at(-1).to = piece.to;
    else pieces.push(piece);
  }
  const seen = new Set();
  const levels = pieces.filter(({ from, to }) => {
    const passage = JSON.stringify(steps.slice(from, to).map(({ midis, start }) => [midis, start - steps[from].start]));
    return !seen.has(passage) && seen.add(passage);
  });
  if (pieces.length > 1) levels.push({ id: "whole", from: 0, to: steps.length });
  return levels.map((level, i) => {
    const whole = level.from === 0 && level.to === steps.length;
    return { ...level, whole, name: whole ? "Toda la canción" : `Nivel ${i + 1}` };
  });
}

// The concerts of a song: a short one, half of it and the whole song. Same result as splitLevels.
export function splitConcerts(steps, bars) {
  if (!steps.length) return [];
  const ends = [LEVEL_BARS, Math.ceil(bars.length / 2)].filter((end, i, all) => end < bars.length && (!i || end > all[0]));
  const concerts = ends.map((end) => ({ id: `first-${end}`, from: 0, to: steps.findLastIndex((step) => step.start < bars[end]) + 1 }));
  concerts.push({ id: "whole", from: 0, to: steps.length });
  return concerts
    .filter(({ to }, i) => i === concerts.length - 1 || (to >= MIN_STEPS && to > (concerts[i - 1]?.to ?? 0) && to < steps.length))
    .map((concert) => {
      const whole = concert.id === "whole";
      return { ...concert, whole, name: whole ? "Gran concierto" : concert.id === `first-${LEVEL_BARS}` ? "Ensayo" : "Media canción" };
    });
}

// results: "clean", "corrected" or "skipped" for each step.
export function starsFor(results) {
  const part = (...kinds) => results.filter((result) => kinds.includes(result)).length / results.length;
  if (!results.length || part("clean", "corrected") < ENOUGH) return 0;
  if (part("clean") >= GREAT) return 3;
  return part("clean") >= GOOD ? 2 : 1;
}

// The best result of every level, kept on this device.
export class Best {
  #storage;
  #key;
  #best; // { "song|hand|game|level": result }

  constructor(storage, key) {
    this.#storage = storage;
    this.#key = key;
    try {
      this.#best = JSON.parse(storage?.getItem(key) ?? null) ?? {};
    } catch {
      this.#best = {};
    }
  }

  get total() {
    return Object.values(this.#best).reduce((sum, result) => sum + result, 0);
  }

  // place: song, hand, game and level.
  get(...place) {
    return this.#best[place.join("|")] ?? 0;
  }

  // Keeps the result only if it is the best so far.
  save(result, ...place) {
    if (result <= this.get(...place)) return;
    this.#best[place.join("|")] = result;
    try {
      this.#storage?.setItem(this.#key, JSON.stringify(this.#best));
    } catch {} // without storage they last until the page is closed
  }
}

export class Stars extends Best {
  base; // the goals of the newer characters are counted from these stars

  constructor(storage) {
    super(storage, KEY);
    this.base = this.#findBase(storage);
  }

  // A player who already had more stars than the first goals finds all the newer ones still ahead.
  #findBase(storage) {
    try {
      const saved = Number(storage?.getItem(BASE_KEY));
      if (saved) return saved;
      const base = Math.max(FIRST_GOALS, this.total);
      storage?.setItem(BASE_KEY, base);
      return base;
    } catch {
      return Math.max(FIRST_GOALS, this.total);
    }
  }
}
