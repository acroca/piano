// Finds which piano keys were struck, given the notes the score expects.
// Free of UI and microphone code so it can be tested with recorded audio.
//
// 1. A sudden rise in several frequency bands marks an attack.
// 2. The spectrum before the attack is subtracted from the spectrum after it, so notes that
//    were already ringing disappear and only the newly struck ones remain.
// 3. That difference is explained as a sum of piano notes (non-negative factorization).
//    Expected notes are free to use; any other note has to earn its place.
import FFT from "./lib/fft.js";

export const HISTORY_SIZE = 32768; // samples needed by feed(); the largest AnalyserNode buffer

const LOWEST = 28; // E1
const HIGHEST = 100; // E7
const MAX_FREQ = 5000;

const WINDOW_S = 0.17; // audio compared before and after each attack
const HAMMER_S = 0.012; // skipped after the attack: mostly hammer noise
const PARTIALS = 14;
const HARMONIC_DECAY = 1.3; // harmonic n is n ** 1.3 times weaker than the first
const RINGING = 0.8; // how much of the earlier sound (its power) still rings after the attack
const ITERATIONS = 30;
const UNEXPECTED_COST = 0.35;

const MAX_TUNING = 30; // cents

const HOP_S = 0.0107; // attack detector step
const FLUX_WINDOW = 1024;
const FLUX_BANDS = 20;
const FLUX_THRESHOLD = 2.2; // mean rise per band, in dB
const ATTACK_GAP_S = 0.05;
const MERGE_S = 0.13; // attacks this close are one: a rolled chord, or a noise just before the note...
const MERGE_FLUX = 0.6; // ...unless the second is much weaker than the first

export class ChordListener {
  minLevel = -60; // dBFS

  #rate;
  #size; // window length in samples (a power of two)
  #fft;
  #hann;
  #spectrum;
  #frame;
  #templates;
  #bins;
  #fluxFft = new FFT(FLUX_WINDOW);
  #fluxHann = hann(FLUX_WINDOW);
  #fluxOut = new Float64Array(FLUX_WINDOW * 2);
  #fluxFrame = new Float64Array(FLUX_WINDOW);
  #edges;
  #bands = []; // band levels of the last hops
  #flux = [0, 0];
  #nextHop = null; // absolute position, in samples, of the next hop to analyse
  #lastAttack = -Infinity;
  #tuning = 0; // of the whole piano, in cents
  #tuningCount = 0;
  #pending = []; // attacks waiting for enough audio after them: { first, last, flux }

  constructor(sampleRate) {
    this.#rate = sampleRate;
    this.#size = 2 ** Math.round(Math.log2(WINDOW_S * sampleRate));
    this.#fft = new FFT(this.#size);
    this.#hann = hann(this.#size);
    this.#spectrum = new Float64Array(this.#size * 2);
    this.#frame = new Float64Array(this.#size);
    this.#bins = Math.floor((MAX_FREQ * this.#size) / sampleRate);
    this.#templates = buildTemplates(this.#size, this.#bins, sampleRate);
    this.#edges = Array.from({ length: FLUX_BANDS + 1 }, (_, i) =>
      Math.round((100 * (8000 / 100) ** (i / FLUX_BANDS) * FLUX_WINDOW) / sampleRate),
    );
  }

  // history: the latest HISTORY_SIZE samples. end: absolute position of the end of that buffer.
  // getExpected() returns the Set of expected MIDI notes. onAttack receives, in order and once
  // there is enough audio after each attack, { time, strengths: Map(midi → strength), piano },
  // with the time in seconds on the clock of "end" and how much it sounds like a piano, from
  // negative (a voice, a knock) to positive. It may change what getExpected() returns next.
  feed(history, end, getExpected, onAttack) {
    const start = end - history.length;
    const hop = Math.round(HOP_S * this.#rate);
    if (this.#nextHop === null || this.#nextHop - FLUX_WINDOW < start) {
      this.#nextHop = Math.max(end - hop, start + FLUX_WINDOW);
      this.#bands = [];
    }
    for (; this.#nextHop <= end; this.#nextHop += hop) this.#findAttack(history, start, hop);

    const after = this.#size + Math.round(HAMMER_S * this.#rate);
    while (this.#pending.length && this.#pending[0].last + after <= end) {
      const { first, last } = this.#pending.shift();
      if (first - this.#size < start) continue; // the page was stalled for too long
      const result = this.#analyse(history, first - start, last - start, getExpected());
      if (result) onAttack({ time: last / this.#rate, ...result });
    }
  }

  #findAttack(history, start, hop) {
    const at = this.#nextHop - FLUX_WINDOW - start;
    for (let i = 0; i < FLUX_WINDOW; i++) this.#fluxFrame[i] = history[at + i] * this.#fluxHann[i];
    this.#fluxFft.realTransform(this.#fluxOut, this.#fluxFrame);
    const floor = 10 ** (this.minLevel / 10) / 50;
    const levels = [];
    for (let b = 0; b < FLUX_BANDS; b++) {
      let sum = 0;
      const last = Math.max(this.#edges[b + 1], this.#edges[b] + 1);
      for (let k = this.#edges[b]; k < last; k++) sum += this.#fluxOut[2 * k] ** 2 + this.#fluxOut[2 * k + 1] ** 2;
      levels.push(10 * Math.log10((sum * 8) / FLUX_WINDOW ** 2 + floor));
    }
    this.#bands.push(levels);
    if (this.#bands.length > 4) this.#bands.shift();
    const before = this.#bands.at(-3);
    let flux = 0;
    if (before) for (let b = 0; b < FLUX_BANDS; b++) flux += Math.max(0, levels[b] - before[b]) / FLUX_BANDS;

    // An attack is a local maximum of the rise.
    const [older, previous] = this.#flux;
    this.#flux = [previous, flux];
    const position = this.#nextHop - hop - FLUX_WINDOW / 2;
    if (previous > FLUX_THRESHOLD && previous > older && previous >= flux && position - this.#lastAttack > ATTACK_GAP_S * this.#rate) {
      this.#lastAttack = position;
      const attack = position - hop;
      const open = this.#pending.at(-1);
      if (open && attack - open.first < MERGE_S * this.#rate && previous > MERGE_FLUX * open.flux) {
        open.last = attack;
        open.flux = Math.max(open.flux, previous);
      } else {
        this.#pending.push({ first: attack, last: attack, flux: previous });
      }
    }
  }

  // The notes struck between two samples of the history, or null if they are too soft.
  #analyse(history, first, last, expected) {
    const before = this.#magnitudes(history, first - this.#size);
    const after = this.#magnitudes(history, last + Math.round(HAMMER_S * this.#rate));
    const target = new Float64Array(this.#bins);
    let power = 0;
    for (let k = 0; k < this.#bins; k++) {
      target[k] = Math.sqrt(Math.max(0, after[k] ** 2 - RINGING * before[k] ** 2));
      power += target[k] ** 2;
    }
    if (10 * Math.log10(power / 3 + 1e-12) < this.minLevel) return null;
    const strengths = explain(target, this.#templates, expected);
    return { strengths, piano: this.#pianoLikeness(history, first, last, strengths, target) };
  }

  // A piano string keeps its pitch and fades slowly from the start, and a chord is a few clear
  // notes at the pitches of the keyboard. A voice glides, swells and falls between the keys.
  // The weights come from a logistic regression on recordings of pianos, speech and noises.
  #pianoLikeness(history, first, last, strengths, target) {
    const half = this.#size / 2;
    const from = last + Math.round(HAMMER_S * this.#rate);
    const before = this.#magnitudes(history, first - half, half);
    const early = this.#magnitudes(history, from, half);
    const late = this.#magnitudes(history, from + half, half);
    let product = 0;
    let earlyPower = 1e-12;
    let latePower = 1e-12;
    for (let k = 0; k < early.length; k++) {
      const a = Math.max(0, early[k] ** 2 - 0.8 * before[k] ** 2);
      const b = Math.max(0, late[k] ** 2 - 0.6 * before[k] ** 2);
      product += Math.sqrt(a * b);
      earlyPower += a;
      latePower += b;
    }
    const steadiness = product / Math.sqrt(earlyPower * latePower);
    const change = 10 * Math.log10(latePower / earlyPower);

    const sorted = [...strengths.values()].sort((a, b) => b - a);
    const all = sorted.reduce((a, b) => a + b, 1e-12);
    const clearness = sorted.slice(0, 4).reduce((a, b) => a + b, 0) / all;

    const offsets = this.#offsets(target, strengths);
    if (steadiness > 0.9 && clearness > 0.6 && offsets.length) this.#updateTuning(offsets);
    const mistuning = average(offsets.map(({ cents, weight }) => ({ value: Math.min(60, Math.abs(cents - this.#tuning)), weight })));

    return (
      10 * steadiness +
      0.5 * clearness -
      0.37 * Math.min(12, Math.max(0, change)) -
      0.27 * Math.min(20, Math.max(0, -change - 6)) -
      0.28 * mistuning -
      4.3
    );
  }

  // Follows the tuning of the piano: it may be a bit sharp or flat as a whole.
  #updateTuning(offsets) {
    const offset = average(offsets.map(({ cents, weight }) => ({ value: cents, weight })));
    if (Math.abs(offset) > MAX_TUNING) return;
    this.#tuningCount++;
    this.#tuning += (offset - this.#tuning) / Math.min(20, this.#tuningCount + 2);
  }

  // How far, in cents, the harmonics of the strongest notes are from the pitch of their keys.
  #offsets(target, strengths) {
    const loudest = Math.max(...strengths.values());
    const offsets = [];
    for (const [midi, strength] of strengths) {
      if (strength < 0.3 * loudest) continue;
      const f0 = 440 * 2 ** ((midi - 69) / 12);
      for (let n = 1; n <= 6; n++) {
        const center = (n * f0 * Math.sqrt(1 + stretchOf(midi) * n * n) * this.#size) / this.#rate;
        const reach = Math.max(1, center * 0.035);
        let peak = Math.round(center);
        for (let k = Math.ceil(center - reach); k <= center + reach; k++) if (target[k] > target[peak]) peak = k;
        const [a, b, c] = [target[peak - 1], target[peak], target[peak + 1]];
        if (!(b > a && b >= c)) continue;
        const exact = peak + (0.5 * (a - c)) / (a - 2 * b + c);
        const cents = 1200 * Math.log2(exact / center);
        // Low partials are measured less precisely than high ones.
        offsets.push({ cents, weight: b * Math.min(1, center / 100) });
      }
    }
    return offsets;
  }

  // Amplitude spectrum, scaled so that a sine of amplitude 1 peaks at 1. "size" is the length
  // of the window; the spectrum has the same bins for any of them.
  #magnitudes(history, from, size = this.#size) {
    const step = this.#size / size;
    this.#frame.fill(0);
    for (let i = 0; i < size; i++) this.#frame[i] = history[from + i] * this.#hann[i * step];
    this.#fft.realTransform(this.#spectrum, this.#frame);
    const out = new Float64Array(this.#bins);
    for (let k = 0; k < this.#bins; k++) out[k] = (Math.hypot(this.#spectrum[2 * k], this.#spectrum[2 * k + 1]) * 4) / size;
    return out;
  }
}

// Multiplicative updates that minimize the Kullback-Leibler divergence between the target and
// a weighted sum of templates, with an extra cost for unexpected notes.
function explain(target, templates, expected) {
  const { from, values } = templates;
  const count = values.length;
  const floor = 1e-6 + 0.002 * Math.max(...target);
  const weights = new Float64Array(count);
  const costs = new Float64Array(count);
  const total = target.reduce((a, b) => a + b, 0);
  for (let n = 0; n < count; n++) {
    weights[n] = total / count;
    costs[n] = 1 + (expected.has(LOWEST + n) ? 0 : UNEXPECTED_COST);
  }
  const model = new Float64Array(target.length);
  for (let i = 0; i <= ITERATIONS; i++) {
    model.fill(floor);
    for (let n = 0; n < count; n++) {
      const t = values[n];
      const w = weights[n];
      for (let j = 0, k = from[n]; j < t.length; j++, k++) model[k] += w * t[j];
    }
    if (i === ITERATIONS) break;
    for (let k = 0; k < model.length; k++) model[k] = target[k] / model[k];
    for (let n = 0; n < count; n++) {
      const t = values[n];
      let sum = 0;
      for (let j = 0, k = from[n]; j < t.length; j++, k++) sum += t[j] * model[k];
      weights[n] *= sum / costs[n];
    }
  }
  return new Map(Array.from(weights, (w, n) => [LOWEST + n, w]));
}

// Strings are stiff: their harmonics are a bit sharper than exact multiples.
const stretchOf = (midi) => 0.0003 * 2 ** (Math.abs(midi - 45) / 14);

// One template per note: its harmonics, as wide as the analysis window makes them.
// Each template adds up to 1.
function buildTemplates(size, bins, rate) {
  const from = [];
  const values = [];
  for (let midi = LOWEST; midi <= HIGHEST; midi++) {
    const f0 = 440 * 2 ** ((midi - 69) / 12);
    const stretch = stretchOf(midi);
    const first = Math.max(0, Math.floor((f0 * size) / rate) - 4);
    const t = new Float64Array(bins - first);
    for (let n = 1; n <= PARTIALS; n++) {
      const f = n * f0 * Math.sqrt(1 + stretch * n * n);
      const center = (f * size) / rate;
      const slack = center * 0.006; // about 10 cents of mistuning
      for (let k = Math.max(first, Math.ceil(center - slack - 2)); k <= center + slack + 2 && k < bins; k++) {
        const distance = Math.max(0, Math.abs(k - center) - slack);
        t[k - first] = Math.max(t[k - first], 0.5 * (1 + Math.cos((Math.PI * distance) / 2)) / n ** HARMONIC_DECAY);
      }
    }
    const sum = t.reduce((a, b) => a + b, 0);
    from.push(first);
    values.push(t.map((v) => v / sum));
  }
  return { from, values };
}

function average(items) {
  const total = items.reduce((sum, { weight }) => sum + weight, 0);
  return total ? items.reduce((sum, { value, weight }) => sum + value * weight, 0) / total : 0;
}

function hann(size) {
  return Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
}
