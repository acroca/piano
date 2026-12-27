// Receives the keys pressed on MIDI keyboards. Free of UI code.
const CHORD_S = 0.05; // keys pressed this close together are reported as one chord
const DRUMS = 9; // channel 10 carries drums, not keys
// Ports that exist without a keyboard: the network session of iPadOS and the loopback of Linux.
const VIRTUAL = /network|session|sesión|through/i;

export const midiSupported = () => Boolean(navigator.requestMIDIAccess);

export class MidiInput {
  #access;
  #onKeys;
  #onChange;
  #chord = new Set();
  #played = null; // the last port that sent a key: it has a keyboard, whatever its name

  // onKeys receives an array of MIDI notes. onChange is called when a keyboard comes or goes.
  // Rejects if the player does not allow it.
  static async open(onKeys, onChange) {
    return new MidiInput(await navigator.requestMIDIAccess(), onKeys, onChange);
  }

  constructor(access, onKeys, onChange) {
    this.#access = access;
    this.#onKeys = onKeys;
    this.#onChange = onChange;
    this.#listen();
    access.onstatechange = () => {
      this.#listen();
      this.#onChange();
    };
  }

  // The name of the connected keyboard, or null.
  get keyboard() {
    const port = this.#ports().find((p) => p === this.#played || !VIRTUAL.test(p.name ?? ""));
    return port ? port.name || "Teclado MIDI" : null;
  }

  #ports() {
    return [...this.#access.inputs.values()].filter((port) => port.state !== "disconnected");
  }

  // Listens to every port, virtual ones too: a keyboard could be behind any of them.
  #listen() {
    for (const port of this.#ports()) port.onmidimessage = ({ data }) => this.#receive(port, data);
  }

  #receive(port, data) {
    for (const midi of pressedKeys(data)) {
      this.#played = port;
      if (!this.#chord.size) {
        setTimeout(() => {
          const chord = [...this.#chord];
          this.#chord.clear();
          this.#onKeys(chord);
        }, CHORD_S * 1000);
      }
      this.#chord.add(midi);
    }
  }
}

// The notes that start in some MIDI bytes. Web MIDI sends one message at a time, but browsers
// that imitate it may join several.
export function pressedKeys(data) {
  const keys = [];
  let status = 0;
  let values = [];
  for (const byte of data) {
    if (byte >= 0xf8) continue; // clock and similar, allowed in the middle of other messages
    if (byte >= 0x80) {
      status = byte;
      values = [];
      continue;
    }
    values.push(byte);
    const type = status & 0xf0;
    if (values.length < (type === 0xc0 || type === 0xd0 ? 1 : 2)) continue;
    // A note with velocity 0 is a released key.
    if (type === 0x90 && (status & 0x0f) !== DRUMS && values[1] > 0) keys.push(values[0]);
    values = [];
  }
  return keys;
}
