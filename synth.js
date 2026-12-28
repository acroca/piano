// A simple piano sound for the notes that the boss plays.
const PARTIALS = [1, 0.45, 0.25, 0.12, 0.06];

export class Synth {
  #context = null;
  #output;

  // Browsers allow sound only if this is called from a tap.
  unlock() {
    if (!window.AudioContext) return;
    if (!this.#context) {
      this.#context = new AudioContext();
      this.#output = this.#context.createDynamicsCompressor();
      this.#output.connect(this.#context.destination);
    }
    this.#context.resume();
  }

  play(midis, seconds) {
    if (this.#context?.state !== "running") return;
    const start = this.#context.currentTime + 0.01;
    for (const midi of midis) {
      const frequency = 440 * 2 ** ((midi - 69) / 12);
      PARTIALS.forEach((level, i) => {
        const oscillator = this.#context.createOscillator();
        oscillator.frequency.value = frequency * (i + 1);
        const gain = this.#context.createGain();
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.25 * level, start + 0.008);
        gain.gain.setTargetAtTime(0, start + 0.01, 0.6 / (i + 1));
        gain.gain.setTargetAtTime(0, start + seconds, 0.06);
        oscillator.connect(gain).connect(this.#output);
        oscillator.start(start);
        oscillator.stop(start + seconds + 0.4);
      });
    }
  }
}
