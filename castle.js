// The game of the castle: every monster carries the notes of a step, written on the staff over
// it. Playing them defeats it. The names aren't shown, so that the player practises reading.
import { drawMonster } from "./monsters.js?v=1";
import { drawStar, FONT, mix, Scene } from "./scene.js?v=2";
import { Staff } from "./staff.js?v=2";

const WALL_X = 205; // right side of the castle
const SPACING_PX = 128; // between monsters
const START_PX = 330; // how far from the wall the first one starts
const NEXT_PX = 210; // the least distance that is left to the next one
const SPEED_PX = 26; // per second
const SHOT_S = 0.28;
const FADE_S = 0.35;
const MAX_SPACE_PX = 19; // between the lines of the staff
const STAFF_TOP = 66;

export class CastleGame extends Scene {
  onArrival = () => {}; // called when a monster reaches the wall
  #staff;
  #notes = []; // for each step: [{ hand, line, clef, name, beats }]
  #distance = START_PX; // from the wall to the current monster
  #shown = null; // the distance drawn, which follows the real one smoothly
  #arrived = false;
  #shot = null; // { index, x, start }: the last star that was thrown

  setLevel(steps, describe, number) {
    super.setLevel(steps, describe, number);
    this.#notes = steps.map((step) => step.notes.map((note) => ({ ...note, hand: describe(note).hand })));
    this.#staff = new Staff(this.#notes.flat());
  }

  place(index, results) {
    super.place(index, results);
    this.#distance = START_PX;
    this.#shown = null;
    this.#arrived = false;
    this.#shot = null;
  }

  moveTo(index, results) {
    super.moveTo(index, results);
    this.#distance = START_PX;
    this.#arrived = false;
  }

  complete(index, result) {
    super.complete(index, result);
    const now = performance.now() / 1000;
    const x = WALL_X + (this.#shown ?? this.#distance) + 34;
    this.#shot = { index, x, start: now };
    if (result !== "skipped") this.burst(x, this.ground - 34, 14, now + SHOT_S);
    this.#distance = Math.min(START_PX, Math.max(NEXT_PX, this.#distance + SPACING_PX));
    this.#shown += SPACING_PX;
    this.#arrived = false;
  }

  win() {
    super.win();
    this.burst(110, this.ground - 190, 60, performance.now() / 1000);
  }

  draw(c, now, elapsed) {
    this.#march(elapsed);
    this.drawScenery(c, now, 0);
    this.drawGround(c, 0, this.width);
    const top = this.ground - 105;
    this.#staff.place(STAFF_TOP + 6, top - STAFF_TOP - 30, MAX_SPACE_PX);
    const { space } = this.#staff;
    c.fillStyle = "rgb(255 253 244 / 0.95)";
    c.beginPath();
    c.roundRect(12, STAFF_TOP, this.width - 24, this.#staff.height + 12, 16);
    c.fill();
    this.#staff.drawLines(c, 26, this.width - 26);

    c.save();
    c.beginPath();
    c.rect(12, STAFF_TOP, this.width - 24, this.#staff.height + 12);
    c.clip();
    c.fillStyle = "#22253a";
    for (const { from } of this.bars) {
      if (from > 0 && from >= this.current) this.#staff.drawBarLine(c, this.#xOf(from) - SPACING_PX / 2);
    }
    const marked = this.playing ?? this.current;
    for (let i = this.steps.length - 1; i >= this.current; i--) {
      const x = this.#xOf(i);
      if (x > this.width + 80) continue;
      if (i === marked) {
        c.fillStyle = "rgb(255 214 64 / 0.55)";
        c.beginPath();
        c.roundRect(x - space * 2.2, STAFF_TOP + 4, space * 4.4, this.#staff.height + 4, 12);
        c.fill();
      }
      this.#staff.drawNotes(c, x, this.#notes[i], i === marked ? "#c01f3a" : "#22253a");
    }
    c.restore();

    this.#drawCastle(c);
    this.drawHero(c, now, 110, this.ground - 92, { scale: 0.68, forward: 6 });
    for (let i = this.current; i < this.steps.length; i++) {
      const x = this.#xOf(i);
      if (x > this.width + 80) break;
      const bump = i === this.current && this.#arrived && !this.still ? Math.abs(Math.sin(now * 5)) * -7 : 0;
      c.save();
      c.translate(x + bump, this.ground);
      drawMonster(c, i, this.still || !this.active ? 0 : now);
      c.restore();
    }
    this.#drawShot(c, now);
    this.drawSparks(c, now);
    if (this.won) this.#drawBanner(c);
  }

  // Where a monster is, and its notes.
  #xOf(index) {
    return WALL_X + this.#shown + 34 + (index - this.current) * SPACING_PX;
  }

  // The monsters walk only while the game listens.
  #march(elapsed) {
    if (this.active && this.playing === null && this.current < this.steps.length) this.#distance = Math.max(0, this.#distance - SPEED_PX * elapsed);
    this.#shown = this.#shown === null || this.still ? this.#distance : mix(this.#shown, this.#distance, Math.min(1, elapsed * 7));
    if (this.#distance > 0 || this.#arrived || this.current >= this.steps.length) return;
    this.#arrived = true;
    this.onArrival();
  }

  #drawCastle(c) {
    const { ground } = this;
    const tower = (x, width, height, color) => {
      c.fillStyle = color;
      c.fillRect(x, ground - height, width, height);
      for (let i = 0; i < 3; i++) c.fillRect(x - 4 + (i * (width + 8 - 14)) / 2, ground - height - 11, 14, 12);
    };
    tower(26, 158, 78, "#9aa3bf");
    tower(18, 40, 104, "#7f89a8");
    tower(152, 40, 104, "#7f89a8");
    c.fillStyle = "#5b3a26";
    c.beginPath();
    c.roundRect(84, ground - 50, 44, 50, [22, 22, 0, 0]);
    c.fill();
    c.fillStyle = "#ffd76a";
    for (const x of [33, 167]) {
      c.beginPath();
      c.roundRect(x, ground - 78, 10, 20, 5);
      c.fill();
    }
  }

  // A star flies to the monster, which then shrinks away.
  #drawShot(c, now) {
    if (!this.#shot) return;
    const { index, x, start } = this.#shot;
    const flight = (now - start) / SHOT_S;
    const fade = (now - start - SHOT_S) / FADE_S;
    if (fade >= 1) {
      this.#shot = null;
      return;
    }
    c.save();
    c.translate(x, this.ground);
    if (fade > 0) {
      c.globalAlpha = 1 - fade;
      c.scale(1 + fade * 0.5, 1 - fade);
    }
    drawMonster(c, index, 0);
    c.restore();
    if (flight >= 1 || this.still) return;
    const y = mix(this.ground - 130, this.ground - 34, flight) - Math.sin(flight * Math.PI) * 30;
    drawStar(c, mix(135, x, flight), y, 15, "#ffd23f", "#c98a00", flight * 9);
  }

  #drawBanner(c) {
    c.font = `900 40px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 8;
    c.lineJoin = "round";
    c.strokeStyle = "#8a3b00";
    c.fillStyle = "#ffd23f";
    c.strokeText("¡Castillo a salvo!", this.width / 2 + 60, this.ground - 50);
    c.fillText("¡Castillo a salvo!", this.width / 2 + 60, this.ground - 50);
  }
}
