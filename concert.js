// The concert: the player performs without stopping, and the audience gets livelier with every
// right note.
import { drawCharacter } from "./characters.js?v=2";
import { drawMonster } from "./monsters.js?v=1";
import { mix, Scene, SHEET_TOP } from "./scene.js?v=5";

const MAX_SPACE_PX = 24; // between the lines of the staff
const STAGE_PX = 215; // height of the stage with the audience, at its normal size
const START_JOY = 0.25;
const RIGHT = 0.07; // how much the audience likes a right note...
const WRONG = 0.05; // ...and dislikes a wrong one
const PATIENCE_S = 5; // without a note, before it calms down
const CALM = 0.03; // per second
const LIVELY = 0.55; // from this joy on it raises its arms
const WILD = 0.85; // and from this one, it throws hearts
const HEART_S = 1.8;

export class ConcertGame extends Scene {
  friends = []; // the characters that the player has, who come to listen
  #joy = START_JOY; // from 0 to 1
  #shown = START_JOY; // follows the real one smoothly
  #lastNote = 0; // time
  #hearts = []; // { x, start }

  place(index, results) {
    super.place(index, results);
    this.#joy = START_JOY;
    this.#hearts = [];
    this.#lastNote = performance.now() / 1000;
  }

  complete(index, result) {
    super.complete(index, result);
    this.#lastNote = performance.now() / 1000;
    if (result === "skipped") return;
    this.#joy = Math.min(1, this.#joy + RIGHT);
    const { x, y } = this.sheet.spot(index);
    if (result === "clean") this.burst(x, y, 6, this.#lastNote);
    if (this.#joy >= WILD) this.#hearts.push({ x: Math.random() * this.width, start: this.#lastNote });
  }

  mistake() {
    super.mistake();
    this.#joy = Math.max(0.1, this.#joy - WRONG);
  }

  win() {
    super.win();
    const now = performance.now() / 1000;
    this.#joy = 1;
    for (let i = 0; i < 4; i++) this.burst(this.width * (0.2 + 0.2 * i), this.ground - 170, 25, now + i * 0.25);
    for (let i = 0; i < 14; i++) this.#hearts.push({ x: Math.random() * this.width, start: now + i * 0.12 });
  }

  draw(c, now, elapsed) {
    const size = Math.min(1.4, Math.max(0.75, this.height / 640));
    if (this.active && !this.won && now - this.#lastNote > PATIENCE_S) this.#joy = Math.max(0.1, this.#joy - CALM * elapsed);
    this.#shown = mix(this.#shown, this.#joy, Math.min(1, elapsed * 4));
    const stageTop = this.height - STAGE_PX * size;
    this.sheet.place(SHEET_TOP, stageTop - SHEET_TOP, this.width, MAX_SPACE_PX);
    this.drawPaper(c);
    this.drawSheet(c, now);
    this.#drawStage(c, now, stageTop, size);
    this.#drawAudience(c, now, size);
    this.#drawHearts(c, now);
    this.drawSparks(c, now);
  }

  #drawStage(c, now, top, size) {
    const { width, height } = this;
    const floor = top + 118 * size;
    c.fillStyle = "#3a2a6b";
    c.fillRect(0, top, width, height - top);
    // Curtains.
    for (const side of [0, 1]) {
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? "#c93350" : "#e0483c";
        const fold = (width * 0.16) / 4;
        c.fillRect(side ? width - (i + 1) * fold : i * fold, top, fold + 1, floor - top);
      }
    }
    // The spotlight grows with the audience.
    const x = width / 2;
    c.fillStyle = `rgb(255 235 150 / ${0.15 + 0.35 * this.#shown})`;
    c.beginPath();
    c.moveTo(x - 24, top);
    c.lineTo(x + 24, top);
    c.lineTo(x + 150 * size, floor);
    c.lineTo(x - 150 * size, floor);
    c.fill();
    c.fillStyle = "#c9824a";
    c.fillRect(0, floor, width, 14 * size);
    c.fillStyle = "#9c5f31";
    c.fillRect(0, floor + 14 * size, width, height);
    c.strokeStyle = "#3b3f58";
    c.lineWidth = 3;
    c.strokeRect(-5, top, width + 10, height);

    this.drawHero(c, now, x - 34 * size, floor, { scale: size * 0.95, forward: 0 });
    this.#drawPiano(c, x + 8 * size, floor, size);
  }

  #drawPiano(c, x, floor, size) {
    c.save();
    c.translate(x, floor);
    c.scale(size, size);
    c.fillStyle = "#22253a";
    for (const leg of [12, 84]) c.fillRect(leg, -30, 7, 30);
    c.beginPath();
    c.roundRect(4, -50, 98, 24, 5);
    c.fill();
    c.beginPath(); // the lid
    c.moveTo(22, -50);
    c.quadraticCurveTo(60, -104, 104, -88);
    c.lineTo(102, -50);
    c.fill();
    c.fillStyle = "#fff";
    c.fillRect(0, -44, 26, 7);
    c.restore();
  }

  // In front of the stage: the other characters that the player has, between monsters. The locked
  // ones stay a secret.
  #drawAudience(c, now, size) {
    const others = this.friends.filter(({ id }) => id !== this.character.id);
    const scale = size * 0.78;
    const gap = 78 * scale + 14;
    const count = Math.floor(this.width / gap);
    const left = (this.width - (count - 1) * gap) / 2;
    const joy = this.#shown;
    for (let i = 0; i < count; i++) {
      const lively = joy >= LIVELY + (i % 4) * 0.07;
      const beat = now * (3 + joy * 4) + i * 1.7;
      const jump = this.still ? 0 : Math.abs(Math.sin(beat)) * (lively ? 6 + 16 * joy : 2);
      c.save();
      c.translate(left + i * gap, this.height - 6 - jump * size);
      c.scale(scale, scale);
      if (!this.still) c.rotate(Math.sin(beat) * 0.09 * joy);
      const friend = i % 2 ? others[(i - 1) / 2] : others[Math.floor(count / 2) + i / 2];
      if (friend) drawCharacter(c, friend, { t: this.still ? 1 : now + i, happy: lively });
      else drawMonster(c, i, this.still ? 0 : now);
      c.restore();
    }
  }

  #drawHearts(c, now) {
    this.#hearts = this.#hearts.filter(({ start }) => now - start < HEART_S);
    if (this.still) return;
    c.fillStyle = "#ff5a7d";
    for (const { x, start } of this.#hearts) {
      const age = (now - start) / HEART_S;
      if (age < 0) continue;
      c.save();
      c.globalAlpha = 1 - age;
      c.translate(x + Math.sin(age * 9) * 12, this.height - 80 - age * 190);
      c.beginPath();
      c.moveTo(0, 12);
      c.bezierCurveTo(-26, -6, -12, -24, 0, -10);
      c.bezierCurveTo(12, -24, 26, -6, 0, 12);
      c.fill();
      c.restore();
    }
  }
}
