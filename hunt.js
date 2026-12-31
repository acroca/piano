// The game of the hunt: for a minute, notes run along the staff, one at a time, and the player
// catches each one by playing it. It doesn't use the song.
import { drawStar, FONT, mix, Scene, SHEET_TOP } from "./scene.js?v=5";
import { Sheet } from "./sheet.js?v=3";

const HUNT_S = 60;
const RUN_S = 10; // what the first note takes to escape...
const MIN_RUN_S = 6; // ...and the fastest one
const FASTER_S = 0.25; // how much faster they run after each catch
const HINT_AT = 0.45; // part of the way where the key is shown
const NEXT_S = 0.35; // between notes
const BLOCKED_S = 0.5; // after a wrong key, so that pressing them all doesn't help
const CATCH_S = 0.3;
const MAX_SPACE_PX = 34; // between the lines of the staff
const FLOOR_PX = 130; // for the character and the jar
const STARS = [5, 10, 16]; // notes that earn each star

const NAMES = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"];
const HALF_TONES = [0, 2, 4, 5, 7, 9, 11];
// The note of the lowest line of each clef, counting white keys from C0.
const LOWEST = { treble: 30, bass: 18 };

// White keys from one to another, both included: 28 is the middle C.
const notes = (clef, from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i).map((white) => ({
    start: 0,
    beats: 1,
    written: 1,
    hand: clef === "treble" ? "right" : "left",
    clef,
    line: (white - LOWEST[clef]) / 2,
    name: NAMES[white % 7],
    midi: 12 + Math.floor(white / 7) * 12 + HALF_TONES[white % 7],
  }));

export const HUNT_LEVELS = [
  { id: "treble-3", name: "Do, Re, Mi", notes: notes("treble", 28, 30) },
  { id: "treble-5", name: "De Do a Sol", notes: notes("treble", 28, 32) },
  { id: "treble-8", name: "De Do a Do", notes: notes("treble", 28, 35) },
  { id: "bass-3", name: "Clave de fa: Do, Re, Mi", notes: notes("bass", 21, 23) },
  { id: "bass-5", name: "Clave de fa: de Do a Sol", notes: notes("bass", 21, 25) },
  { id: "both-5", name: "Las dos claves", notes: [...notes("treble", 28, 32), ...notes("bass", 21, 25)] },
  { id: "both-8", name: "¡Todas las notas!", notes: [...notes("treble", 28, 35), ...notes("bass", 21, 27)] },
];

export const huntStars = (caught) => STARS.filter((least) => caught >= least).length;

export class HuntGame extends Scene {
  onHint = () => {}; // called with the note whose key has to be shown, or null
  onEnd = () => {};
  record = 0;
  caught = 0;
  #notes = [];
  #note = null; // the one that is running
  #way = 0; // the part of its way that it has run
  #left = HUNT_S;
  #wait = 0; // seconds until the next note
  #hinted = false;
  #blocked = -Infinity; // the keys don't count until this time
  #gone = null; // { note, x, start, caught }: the last one that was caught or escaped

  setHunt(level, number) {
    this.#notes = level.notes;
    super.setLevel([], new Sheet([{ start: 0, notes: level.notes }], [], [{ measures: [{ start: 0 }] }], Infinity, { open: true }), number);
  }

  place(index, results) {
    super.place(index, results);
    this.caught = 0;
    this.#note = null;
    this.#left = HUNT_S;
    this.#wait = 1;
    this.#gone = null;
    this.#blocked = -Infinity;
  }

  get progress() {
    return this.#left / HUNT_S;
  }

  // matches: says whether a key is a right way to play a note. Returns "caught", "wrong" or null.
  press(midis, matches) {
    const now = performance.now() / 1000;
    if (!this.#note || now < this.#blocked) return null;
    if (!midis.every((midi) => matches(midi, this.#note.midi))) {
      this.#blocked = now + BLOCKED_S;
      this.mistake();
      this.#hint();
      return "wrong";
    }
    this.caught++;
    this.#finishNote(true);
    return "caught";
  }

  get note() {
    return this.#note;
  }

  #hint() {
    if (this.#hinted) return;
    this.#hinted = true;
    this.onHint(this.#note);
  }

  #finishNote(caught) {
    const now = performance.now() / 1000;
    const x = this.#x;
    this.#gone = { note: this.#note, x, start: now, caught };
    this.results.push(caught && !this.#hinted ? "clean" : "corrected");
    if (caught) this.burst(x, this.sheet.noteY(this.#note), 14, now + CATCH_S);
    this.#note = null;
    this.#wait = NEXT_S;
    this.onHint(null);
  }

  #run(elapsed) {
    if (!this.active || this.won || this.#left <= 0) return;
    this.#left = Math.max(0, this.#left - elapsed);
    if (!this.#left) {
      this.#note = null;
      this.onHint(null);
      this.onEnd();
      return;
    }
    if (!this.#note) {
      this.#wait -= elapsed;
      if (this.#wait > 0) return;
      const others = this.#notes.filter((note) => note !== this.#gone?.note);
      this.#note = others[Math.floor(Math.random() * others.length)];
      this.#way = 0;
      this.#hinted = false;
      return;
    }
    this.#way += elapsed / Math.max(MIN_RUN_S, RUN_S - this.caught * FASTER_S);
    if (this.#way >= HINT_AT) this.#hint();
    if (this.#way >= 1) this.#finishNote(false);
  }

  get #x() {
    return mix(this.width - 50, this.sheet.left + this.sheet.space, this.#way);
  }

  win() {
    super.win();
    this.burst(this.width / 2, this.ground - 150, 60, performance.now() / 1000);
  }

  draw(c, now, elapsed) {
    this.sheet.place(SHEET_TOP, this.ground - FLOOR_PX - SHEET_TOP, this.width, MAX_SPACE_PX);
    this.#run(elapsed);
    this.drawPaper(c);
    this.drawGround(c);
    this.sheet.draw(c, now, { current: 0, results: [], until: 0, still: this.still });
    if (this.#note) {
      const hop = this.still ? 0 : Math.abs(Math.sin(now * 5)) * 7;
      this.sheet.drawNote(c, this.#x, this.#note, { face: "singing", hop, glow: true, now: this.still ? 0 : now });
    }
    this.#drawGone(c, now);
    this.drawHero(c, now, 110, this.ground, { scale: 0.95 });
    this.#drawJar(c);
    this.drawSparks(c, now);
  }

  // A star reaches the note that was caught; the one that escapes jumps out of the staff.
  #drawGone(c, now) {
    if (!this.#gone) return;
    const { note, x, start, caught } = this.#gone;
    const part = (now - start) / CATCH_S;
    if (caught && part < 1) {
      const y = this.sheet.noteY(note);
      this.sheet.drawNote(c, x, note, { face: "happy" });
      if (!this.still) drawStar(c, mix(140, x, part), mix(this.ground - 60, y, part), 20, "#ffd23f", "#c98a00", part * 6);
    } else if (!caught && part < 2) {
      c.save();
      c.globalAlpha = 1 - part / 2;
      this.sheet.drawNote(c, x - part * 30, note, { face: "waiting", hop: part * 60 });
      c.restore();
    }
  }

  // The jar with the notes caught so far.
  #drawJar(c) {
    const x = this.width - 150;
    const { ground } = this;
    c.fillStyle = "rgb(190 228 250 / 0.75)";
    c.strokeStyle = "#3b3f58";
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(x - 48, ground - 92, 96, 92, 18);
    c.fill();
    c.stroke();
    c.fillStyle = "#c9824a";
    c.beginPath();
    c.roundRect(x - 40, ground - 106, 80, 17, 6);
    c.fill();
    c.stroke();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#22253a";
    c.font = `900 46px ${FONT}`;
    c.fillText(this.caught, x, ground - 44);
    if (!this.record) return;
    c.font = `800 20px ${FONT}`;
    c.textAlign = "right";
    c.fillText(`Récord: ${this.record}`, x - 64, ground - 24);
  }
}
