// The levels of a song in the game, the stars they earn and where they are kept. Free of UI code.
const KEY = "stars";
const LEVEL_MEASURES = 4;
const MIN_STEPS = 4; // shorter pieces join the level before them
const GOOD = 0.7; // part of the steps played right the first time that earns two stars...
const GREAT = 0.9; // ...and three
const ENOUGH = 0.5; // part of the steps that has to be played, not skipped, to earn any star

// Cuts the steps into levels of a few measures, plus one with the whole song. A repeated passage
// makes only one level. measures: [{ start, number }], in playing order.
// Returns [{ id, name, from, to, whole }], where from and to are indexes of steps.
export function splitLevels(steps, measures) {
  const pieces = [];
  for (let m = 0; m < measures.length; m += LEVEL_MEASURES) {
    const start = measures[m].start;
    const end = measures[m + LEVEL_MEASURES]?.start ?? Infinity;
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

// results: "clean", "corrected" or "skipped" for each step.
export function starsFor(results) {
  const part = (...kinds) => results.filter((result) => kinds.includes(result)).length / results.length;
  if (!results.length || part("clean", "corrected") < ENOUGH) return 0;
  if (part("clean") >= GREAT) return 3;
  return part("clean") >= GOOD ? 2 : 1;
}

// The best stars of every level, kept on this device.
export class Stars {
  #storage;
  #best; // { "song|hand|game|level": stars }

  constructor(storage) {
    this.#storage = storage;
    try {
      this.#best = JSON.parse(storage?.getItem(KEY) ?? null) ?? {};
    } catch {
      this.#best = {};
    }
  }

  get total() {
    return Object.values(this.#best).reduce((sum, stars) => sum + stars, 0);
  }

  // place: song, hand, game and level.
  get(...place) {
    return this.#best[place.join("|")] ?? 0;
  }

  // Keeps the stars only if they are the best so far.
  save(stars, ...place) {
    if (stars <= this.get(...place)) return;
    this.#best[place.join("|")] = stars;
    try {
      this.#storage?.setItem(KEY, JSON.stringify(this.#best));
    } catch {} // without storage they last until the page is closed
  }
}
