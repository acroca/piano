// Shows the song as bars that fall onto the keys of the drawn piano. The bars stop when they
// reach the keys and wait there until the player strikes them.
const COLORS = { left: "#c08bf5", right: "#62b0ff" };
const BACKGROUND = "#15181f";
const VISIBLE_BEATS = 6;
const MIN_BEAT_PX = 64;
const MAX_BEAT_PX = 120;
const GAP_PX = 4; // between a bar and the next one on the same key
const MIN_BAR_PX = 14;
const TAP_PX = 8; // a touch that moves less than this is a tap
const SLIDE_MS_PER_BEAT = 350;
const SLIDE_MIN_MS = 180;
const SLIDE_MAX_MS = 450;

export class FallingNotes {
  #canvas;
  #keyboard;
  #onChoose;
  #steps = [];
  #bars = []; // { midi, black, hand, label, start, end, index }, white keys first
  #measures = [];
  #current = 0; // index of the step that waits on the keys
  #beat = 0; // the moment of the song that is at the keys now
  #slide = null; // { from, to, start, duration }
  #frame = null;
  #drag = null; // { y, beat, moved }

  // keyboard: the Keyboard under the canvas. onChoose receives the index of the step that the
  // player taps or drags to the keys.
  constructor(canvas, keyboard, onChoose) {
    this.#canvas = canvas;
    this.#keyboard = keyboard;
    this.#onChoose = onChoose;
    new ResizeObserver(() => this.#draw()).observe(canvas);
    canvas.addEventListener("pointerdown", (event) => this.#startDrag(event));
    canvas.addEventListener("pointermove", (event) => this.#moveDrag(event));
    canvas.addEventListener("pointerup", (event) => this.#endDrag(event));
    canvas.addEventListener("pointercancel", () => this.#cancelDrag());
  }

  // describe(note) returns { hand: "left" or "right", label }.
  setSong(steps, measures, describe) {
    this.#steps = steps;
    this.#measures = measures;
    this.#bars = steps
      .flatMap((step, index) =>
        step.notes.map((note) => ({
          ...describe(note),
          midi: note.midi,
          black: this.#keyboard.place(note.midi).black,
          start: note.start,
          end: note.start + note.beats,
          index,
        })),
      )
      .sort((a, b) => a.black - b.black);
    this.#slide = null;
    this.#beat = steps[0]?.start ?? 0;
  }

  // Lets the bars fall until this step is on the keys, or all of them if there is no such step.
  show(index) {
    this.#current = index;
    this.#drag = null;
    const to = this.#steps[index]?.start ?? Math.max(0, ...this.#bars.map((bar) => bar.end));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = still ? 0 : Math.min(SLIDE_MAX_MS, Math.max(SLIDE_MIN_MS, Math.abs(to - this.#beat) * SLIDE_MS_PER_BEAT));
    this.#slide = { from: this.#beat, to, start: performance.now(), duration };
    this.#frame ??= requestAnimationFrame((now) => this.#animate(now));
  }

  #animate(now) {
    this.#frame = null;
    if (this.#slide) {
      const { from, to, start, duration } = this.#slide;
      const progress = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      this.#beat = from + (to - from) * (1 - (1 - progress) ** 2);
      if (progress === 1) this.#slide = null;
      else this.#frame = requestAnimationFrame((later) => this.#animate(later));
    }
    this.#draw();
  }

  get #beatHeight() {
    return Math.min(MAX_BEAT_PX, Math.max(MIN_BEAT_PX, this.#canvas.clientHeight / VISIBLE_BEATS));
  }

  #draw() {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (!width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    if (this.#canvas.width !== Math.round(width * ratio) || this.#canvas.height !== Math.round(height * ratio)) {
      this.#canvas.width = Math.round(width * ratio);
      this.#canvas.height = Math.round(height * ratio);
    }
    const context = this.#canvas.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = BACKGROUND;
    context.fillRect(0, 0, width, height);

    const left = this.#keyboard.left - this.#canvas.getBoundingClientRect().left;
    const beatHeight = this.#beatHeight;
    const yOf = (beat) => height - (beat - this.#beat) * beatHeight;
    this.#drawGuides(context, left, height, yOf);
    for (const bar of this.#bars) this.#drawBar(context, bar, left, height, yOf);
  }

  // A line for every measure, and one between octaves.
  #drawGuides(context, left, height, yOf) {
    const { width } = this.#keyboard;
    context.fillStyle = "#2b303b";
    for (const x of this.#keyboard.octaves()) context.fillRect(Math.round(left + x), 0, 1, height);
    context.font = "600 14px -apple-system, system-ui, sans-serif";
    context.textAlign = "left";
    context.textBaseline = "bottom";
    for (const { start, number } of this.#measures) {
      const y = yOf(start);
      if (y < 0 || y > height + 1) continue;
      context.fillStyle = "#4a5160";
      context.fillRect(left, Math.round(y) - 1, width, 1);
      context.fillStyle = "#8b93a3";
      if (number > 0) context.fillText(number, left + 4, y - 3);
    }
  }

  #drawBar(context, { midi, black, hand, label, start, end, index }, left, height, yOf) {
    const bottom = yOf(start);
    const top = Math.min(yOf(end) + GAP_PX, bottom - MIN_BAR_PX);
    if (bottom < 0 || top > height) return;
    const place = this.#keyboard.place(midi);
    const x = left + place.left + 1;
    const width = place.width - 2;
    context.globalAlpha = index < this.#current ? 0.35 : 1;
    context.fillStyle = COLORS[hand];
    context.beginPath();
    context.roundRect(x, top, width, bottom - top, Math.min(7, width / 3));
    context.fill();
    context.lineWidth = index === this.#current ? 3 : 1;
    context.strokeStyle = index === this.#current ? "#fff" : BACKGROUND;
    context.stroke();
    const size = Math.min(17, width * (black ? 0.5 : 0.42), (bottom - top) * 0.8);
    context.font = `700 ${size}px -apple-system, system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "bottom";
    context.fillStyle = "#10131a";
    context.fillText(label, x + width / 2, bottom - 4);
    context.globalAlpha = 1;
  }

  // --- Moving through the song by hand ---

  #startDrag(event) {
    if (!this.#steps.length) return;
    this.#canvas.setPointerCapture(event.pointerId);
    this.#slide = null;
    this.#drag = { y: event.clientY, beat: this.#beat, moved: false };
  }

  #moveDrag(event) {
    if (!this.#drag) return;
    const distance = event.clientY - this.#drag.y;
    if (Math.abs(distance) > TAP_PX) this.#drag.moved = true;
    if (!this.#drag.moved) return;
    const last = this.#steps.at(-1).start;
    this.#beat = Math.min(last, Math.max(this.#steps[0].start, this.#drag.beat + distance / this.#beatHeight));
    this.#draw();
  }

  #endDrag(event) {
    if (!this.#drag) return;
    const { moved } = this.#drag;
    this.#drag = null;
    const box = this.#canvas.getBoundingClientRect();
    const beat = moved ? this.#beat : this.#beat + (box.bottom - event.clientY) / this.#beatHeight;
    this.#onChoose(moved ? this.#nearest(beat) : (this.#barAt(event.clientX, beat)?.index ?? this.#nearest(beat)));
  }

  #cancelDrag() {
    if (this.#drag) this.show(this.#current);
  }

  #barAt(clientX, beat) {
    const x = clientX - this.#keyboard.left;
    return this.#bars.findLast(({ midi, start, end }) => {
      const place = this.#keyboard.place(midi);
      return beat >= start && beat <= end && x >= place.left && x <= place.left + place.width;
    });
  }

  #nearest(beat) {
    const distance = (step) => Math.abs(step.start - beat);
    return this.#steps.reduce((best, step, i, all) => (distance(step) < distance(all[best]) ? i : best), 0);
  }
}
