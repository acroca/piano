// Draws the part of the piano a song uses and marks the keys to press.
const BLACK = [1, 3, 6, 8, 10]; // pitch classes
const isBlack = (midi) => BLACK.includes(midi % 12);

export class Keyboard {
  #container;
  #keys = new Map(); // midi → element
  #places = new Map(); // midi → { left, width, black }, as fractions of the width

  constructor(container) {
    this.#container = container;
  }

  // Shows whole octaves, from C to B, with room for all these notes.
  setRange(midis) {
    const first = Math.floor(Math.min(...midis) / 12) * 12;
    const last = Math.floor(Math.max(...midis) / 12) * 12 + 11;
    const whiteWidth = 100 / (((last - first + 1) / 12) * 7);
    this.#keys.clear();
    this.#places.clear();
    let whites = 0;
    for (let midi = first; midi <= last; midi++) {
      const key = document.createElement("div");
      key.className = isBlack(midi) ? "key black" : "key";
      const width = isBlack(midi) ? whiteWidth * 0.64 : whiteWidth;
      key.style.width = `${width}%`;
      const left = whites * whiteWidth - (isBlack(midi) ? width / 2 : 0);
      key.style.left = `${left}%`;
      this.#places.set(midi, { left: left / 100, width: width / 100, black: isBlack(midi) });
      if (!isBlack(midi)) whites++;
      this.#keys.set(midi, key);
    }
    this.#container.replaceChildren(...this.#keys.values());
  }

  // Where the keyboard is in the window, and its width, in pixels.
  get left() {
    return this.#container.getBoundingClientRect().left;
  }

  get width() {
    return this.#container.clientWidth;
  }

  // Where a key is, in pixels from the left of the keyboard.
  place(midi) {
    const { left, width, black } = this.#places.get(midi);
    return { left: left * this.width, width: width * this.width, black };
  }

  // The left edges of the octaves, and the right edge of the last one.
  octaves() {
    const starts = [...this.#places.keys()].filter((midi) => midi % 12 === 0);
    return [...starts.map((midi) => this.place(midi).left), this.width];
  }

  // keys: [{ midi, hand: "left" or "right", label }]. Replaces the previous marks.
  mark(keys) {
    for (const key of this.#keys.values()) {
      key.classList.remove("left", "right");
      key.replaceChildren();
    }
    for (const { midi, hand, label } of keys) {
      const key = this.#keys.get(midi);
      key.classList.add(hand);
      // A new element each time, so that its animation shows that the same key is needed again.
      key.replaceChildren(Object.assign(document.createElement("span"), { textContent: label }));
    }
    this.#container.setAttribute("aria-label", keys.length ? `Teclas: ${keys.map((k) => k.label).join(", ")}` : "Teclado");
  }
}
