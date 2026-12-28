// The platform game: a platform for every step of the song, as high as its notes. The character
// jumps to the next one when the player strikes it.
import { drawStar, FONT, HAND_COLORS, mix, Scene } from "./scene.js?v=2";

const MIN_STEP_PX = 104; // between platforms
const MAX_STEP_PX = 210;
const BEAT_PX = 104;
const PLATFORM_PX = 82;
const MAX_CLIMB_PX = 280; // between the lowest and the highest platform
const LABEL_PX = 28;
const HERO_PX = 100; // room for the character over a platform
const HERO_AT = 0.3; // where the camera keeps the character, as a part of the width
const JUMP_S = 0.42;

export class PlatformGame extends Scene {
  #platforms = []; // { x, height, labels: [{ hand, label }] }, with height from 0 to 1
  #goalX = 0;
  #jump = null; // { x, y, start }: where and when the last jump started
  #hero = { x: 0, y: 0 };
  #camera = null;

  setLevel(steps, describe, number) {
    super.setLevel(steps, describe, number);
    const tops = steps.map((step) => Math.max(...step.midis));
    const lowest = Math.min(...tops);
    const range = Math.max(1, Math.max(...tops) - lowest);
    let x = 170;
    this.#platforms = steps.map((step, i) => {
      if (i) x += Math.min(MAX_STEP_PX, Math.max(MIN_STEP_PX, (step.start - steps[i - 1].start) * BEAT_PX));
      const labels = [...step.notes].sort((a, b) => b.midi - a.midi).map(describe);
      return { x, height: (tops[i] - lowest) / range, labels };
    });
    this.#goalX = x + 190;
    this.#camera = null;
  }

  place(index, results) {
    super.place(index, results);
    this.#jump = null;
  }

  complete(index, result) {
    super.complete(index, result);
    const now = performance.now() / 1000;
    this.#jump = { ...this.#hero, start: now };
    if (result === "clean") this.burst(this.#platforms[index].x, this.#floor(index) - 40, 10, now + JUMP_S * 0.7);
  }

  moveTo(index, results) {
    super.moveTo(index, results);
    this.#jump = { ...this.#hero, start: performance.now() / 1000 };
  }

  win() {
    super.win();
    const now = performance.now() / 1000;
    this.#jump = { ...this.#hero, start: now };
    this.burst(this.#goalX, this.ground - 110, 60, now + JUMP_S);
  }

  // Index of the platform under the character: -1 on the ground at the start.
  get #at() {
    return this.won ? this.#platforms.length : this.current - 1;
  }

  // The top of a platform, or the ground before the first one and after the last one.
  #floor(index) {
    const platform = this.#platforms[index];
    if (!platform) return this.ground;
    const tallest = Math.max(...this.#platforms.map((p) => p.labels.length)) * LABEL_PX + 30;
    const top = HERO_PX + 46;
    const lowest = Math.max(top, this.height - tallest - 24);
    return mix(lowest, Math.max(top, lowest - MAX_CLIMB_PX), platform.height);
  }

  #xOf(index) {
    if (index < 0) return 50;
    return this.#platforms[index]?.x ?? this.#goalX;
  }

  draw(c, now) {
    const air = this.#moveHero(now);
    const target = this.#hero.x - this.width * HERO_AT;
    this.#camera = this.#camera === null || this.still ? target : mix(this.#camera, target, 0.1);
    this.drawScenery(c, now, this.#camera);
    c.save();
    c.translate(-this.#camera, 0);
    // Solid ground only at the start and at the goal.
    this.drawGround(c, -900, 105);
    this.drawGround(c, this.#goalX - 70, this.#goalX + 1600);
    this.#platforms.forEach((platform, i) => {
      if (platform.x > this.#camera - 100 && platform.x < this.#camera + this.width + 100) this.#drawPlatform(c, platform, i, now);
    });
    this.#drawGoal(c, now);
    this.drawHero(c, now, this.#hero.x, this.#hero.y, { air });
    this.drawSparks(c, now);
    c.restore();
  }

  // Returns whether the character is in the air.
  #moveHero(now) {
    const x = this.#xOf(this.#at);
    const y = this.#floor(this.#at);
    const part = this.#jump && !this.still ? Math.min(1, (now - this.#jump.start) / JUMP_S) : 1;
    if (part === 1) {
      this.#jump = null;
      this.#hero = { x, y };
      return false;
    }
    const { x: fromX, y: fromY } = this.#jump;
    this.#hero = { x: mix(fromX, x, part), y: mix(fromY, y, part) - Math.sin(part * Math.PI) * 60 };
    return true;
  }

  #drawPlatform(c, { x, labels }, index, now) {
    const top = this.#floor(index);
    const left = x - PLATFORM_PX / 2;
    const blockHeight = labels.length * LABEL_PX + 22;
    const bar = this.bars.find(({ from }) => from === index);
    if (bar) this.#drawBarSign(c, bar.number, left - 11);
    if (index === (this.playing ?? this.current)) {
      const glow = this.still ? 0.8 : 0.65 + 0.35 * Math.sin(now * 5);
      c.strokeStyle = `rgb(255 225 70 / ${glow})`;
      c.lineWidth = 7;
      c.beginPath();
      c.roundRect(left - 4, top - 4, PLATFORM_PX + 8, blockHeight + 8, 16);
      c.stroke();
    }
    c.fillStyle = this.theme.block;
    c.beginPath();
    c.roundRect(left, top, PLATFORM_PX, blockHeight, 12);
    c.fill();
    c.fillStyle = this.theme.top;
    c.beginPath();
    c.roundRect(left, top, PLATFORM_PX, 14, [12, 12, 5, 5]);
    c.fill();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 18px ${FONT}`;
    labels.forEach(({ hand, label }, i) => {
      const y = top + 18 + i * LABEL_PX;
      c.fillStyle = HAND_COLORS[hand];
      c.beginPath();
      c.roundRect(left + 8, y, PLATFORM_PX - 16, LABEL_PX - 3, 8);
      c.fill();
      c.fillStyle = "#fff";
      c.fillText(label, x, y + LABEL_PX / 2 - 1);
    });
    if (index >= this.current) {
      const bob = this.still ? 0 : Math.sin(now * 3 + index) * 3;
      drawStar(c, x, top - 26 + bob, 12, "#ffd23f", "#c98a00");
    }
  }

  // A post before the first platform of a bar.
  #drawBarSign(c, number, x) {
    c.fillStyle = "rgb(20 24 50 / 0.35)";
    c.fillRect(x - 1.5, 70, 3, this.height);
    c.fillStyle = "#1d2050";
    c.beginPath();
    c.roundRect(x - 17, 66, 34, 26, 8);
    c.fill();
    c.fillStyle = "#ffd23f";
    c.font = `800 16px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(number, x, 80);
  }

  #drawGoal(c, now) {
    const x = this.#goalX + 62;
    const top = this.ground - 130;
    c.fillStyle = "#f4f4f8";
    c.fillRect(x, top, 7, 130);
    const wave = this.still ? 0 : Math.sin(now * 4) * 5;
    c.fillStyle = "#ff4d6d";
    c.beginPath();
    c.moveTo(x + 7, top + 4);
    c.quadraticCurveTo(x + 40, top + 4 + wave, x + 72, top + 26 + wave);
    c.quadraticCurveTo(x + 40, top + 38, x + 7, top + 50);
    c.fill();
    drawStar(c, x + 27, top + 27, 12, "#ffd23f", "#ffd23f");
  }
}
