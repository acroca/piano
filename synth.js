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

  // Many short claps that start and end little by little.
  applaud(seconds) {
    if (this.#context?.state !== "running") return;
    const { sampleRate, currentTime } = this.#context;
    const buffer = this.#context.createBuffer(1, sampleRate * seconds, sampleRate);
    const samples = buffer.getChannelData(0);
    const clapLength = sampleRate * 0.02;
    for (let clap = 0; clap < seconds * 90; clap++) {
      const start = Math.floor(Math.random() * (samples.length - clapLength));
      const part = start / samples.length;
      const level = Math.min(1, part * 5, (1 - part) * 2) * (0.3 + Math.random() * 0.7);
      for (let i = 0; i < clapLength; i++) samples[start + i] += (Math.random() * 2 - 1) * level * Math.exp((-5 * i) / clapLength);
    }
    const source = this.#context.createBufferSource();
    source.buffer = buffer;
    const filter = this.#context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1500;
    filter.Q.value = 0.6;
    const gain = this.#context.createGain();
    gain.gain.value = 0.35;
    source.connect(filter).connect(gain).connect(this.#output);
    source.start(currentTime);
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
