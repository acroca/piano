// What the games have in common: a canvas that is redrawn all the time, the notebook with the
// score, sparks, the progress bar and the character. Each game extends Scene and draws the rest.
import { drawCharacter } from "./characters.js?v=2";

export const FONT = "-apple-system, system-ui, sans-serif";
export const FALL_S = 0.6; // the stumble after a wrong note
const STREAK = 5; // steps without a mistake that light up the character
const BUTTONS_PX = 380;
const STREAK_PX = 190;
const SQUARE_PX = 24;
export const SHEET_TOP = 60; // under the buttons
const SPARK_S = 1.1;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
export const mix = (a, b, part) => a + (b - a) * part;

export class Scene {
  character;
  active = false; // whether the game is listening to the player
  canvas;
  sheet = null; // the Sheet with the steps
  steps = [];
  results = [];
  current = 0; // index of the step to play now
  fell = -Infinity; // time of the last mistake
  won = false;
  playing = null; // index of the step that the game plays as an example, or null
  bars = []; // [{ from, to }], where from and to are indexes of steps
  #sparks = []; // { x, y, vx, vy, color, start }
  #frame = null;
  #last = 0;

  constructor(canvas) {
    this.canvas = canvas;
  }

  // --- What happens in the game ---

  // sheet: a Sheet with those steps. number: which level it is.
  setLevel(steps, sheet, number) {
    this.steps = steps;
    this.sheet = sheet;
    this.number = number;
    this.#sparks = [];
  }

  // Starts from a step. results: of the steps before it.
  place(index, results) {
    this.results = [...results];
    this.current = index;
    this.fell = -Infinity;
    this.won = false;
    this.#sparks = [];
  }

  // The player goes on from another step. results: of the steps before it.
  moveTo(index, results) {
    this.results = [...results];
    this.current = index;
    this.fell = -Infinity;
  }

  // The player has completed or skipped a step.
  complete(index, result) {
    this.results[index] = result;
    this.current = index + 1;
    this.fell = -Infinity;
  }

  mistake() {
    this.fell = performance.now() / 1000;
  }

  win() {
    this.won = true;
  }

  set running(running) {
    cancelAnimationFrame(this.#frame);
    this.#frame = null;
    this.#last = performance.now() / 1000;
    if (running) this.#loop();
  }

  #loop() {
    this.#frame = requestAnimationFrame(() => {
      const now = performance.now() / 1000;
      this.#draw(now, Math.min(0.1, now - this.#last));
      this.#last = now;
      this.#loop();
    });
  }

  // --- Sizes ---

  get still() {
    return reducedMotion.matches;
  }

  get width() {
    return this.canvas.clientWidth;
  }

  get height() {
    return this.canvas.clientHeight;
  }

  get ground() {
    return this.height - 26;
  }

  // The streak of steps played right the first time, up to now.
  get streak() {
    return this.results.length - 1 - this.results.findLastIndex((result) => result !== "clean");
  }

  // The part of the bar over the score that is filled.
  get progress() {
    return this.current / this.steps.length;
  }

  // --- Drawing ---

  // draw(c, now, elapsed) is what each game adds under the progress bar.
  #draw(now, elapsed) {
    const { width, height } = this;
    if (!width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
    }
    const c = this.canvas.getContext("2d");
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.draw(c, now, elapsed);
    this.#drawProgress(c);
  }

  // Squared paper.
  drawPaper(c) {
    c.fillStyle = "#fffaf0";
    c.fillRect(0, 0, this.width, this.height);
    c.fillStyle = "#dcebf7";
    for (let y = SQUARE_PX; y < this.height; y += SQUARE_PX) c.fillRect(0, y, this.width, 1);
    for (let x = SQUARE_PX; x < this.width; x += SQUARE_PX) c.fillRect(x, 0, 1, this.height);
  }

  // A floor drawn with a pencil.
  drawGround(c) {
    c.fillStyle = "#e3f3cf";
    c.fillRect(0, this.ground, this.width, this.height - this.ground);
    c.strokeStyle = "#5c8f3a";
    c.lineWidth = 3;
    c.lineCap = "round";
    c.beginPath();
    for (let x = 0; x <= this.width + 10; x += 10) c.lineTo(x, this.ground + Math.sin(x * 0.07) * 1.2);
    for (let x = 14; x < this.width; x += 46) {
      c.moveTo(x, this.ground + 15);
      c.lineTo(x + 6, this.ground + 7);
      c.lineTo(x + 11, this.ground + 15);
    }
    c.stroke();
  }

  // until: the steps from this one on are not shown yet.
  drawSheet(c, now, until) {
    const { results, still } = this;
    this.sheet.draw(c, now, { current: this.playing ?? this.current, results, until, still });
  }

  // The character with its feet at a point. During a stumble it hops towards "forward" pixels.
  // tumbling: whether it is falling down, turned by "angle".
  drawHero(c, now, x, y, { scale = 0.72, air = false, forward = 16, tumbling = false, angle = 0 } = {}) {
    const fall = (now - this.fell) / FALL_S;
    const stumbling = fall < 1;
    const dizzy = stumbling || tumbling;
    if (stumbling && !this.still) {
      x += Math.sin(fall * Math.PI) * forward;
      y -= Math.abs(Math.sin(fall * Math.PI * 2)) * 14;
    }
    if (this.won && !air && !this.still) y -= Math.abs(Math.sin(now * 6)) * 22;
    if (this.streak >= STREAK) {
      const size = scale * 80;
      const aura = c.createRadialGradient(x, y - size / 2, size * 0.15, x, y - size / 2, size);
      aura.addColorStop(0, "rgb(255 220 60 / 0.95)");
      aura.addColorStop(1, "rgb(255 140 0 / 0)");
      c.fillStyle = aura;
      c.fillRect(x - size, y - size * 1.5, size * 2, size * 2);
    }
    c.save();
    c.translate(x, y);
    const breath = air || this.still ? 0 : Math.sin(now * 4) * 0.025;
    c.scale(scale * (1 - breath), scale * (1 + breath) * (air ? 1.08 : 1));
    if (stumbling) c.rotate(Math.sin(fall * Math.PI * 4) * 0.18);
    if (angle) {
      c.translate(0, -35); // around the middle of the body
      c.rotate(angle);
      c.translate(0, 35);
    }
    drawCharacter(c, this.character, { t: this.still ? 1 : now, air, dizzy, happy: this.won });
    c.restore();
  }

  burst(x, y, count, start) {
    if (this.still) return;
    const colors = ["#ffd23f", "#ff6fae", "#4cc9f0", "#7dff9b", "#fff"];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 2 * Math.PI;
      const speed = 60 + Math.random() * (count > 20 ? 320 : 120);
      this.#sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 120, color: colors[i % colors.length], start });
    }
  }

  drawSparks(c, now) {
    this.#sparks = this.#sparks.filter((spark) => now - spark.start < SPARK_S);
    for (const { x, y, vx, vy, color, start } of this.#sparks) {
      const age = now - start;
      if (age < 0) continue;
      c.globalAlpha = 1 - age / SPARK_S;
      drawStar(c, x + vx * age, y + vy * age + 260 * age * age, 7, color, color);
    }
    c.globalAlpha = 1;
  }

  // How much of the level is done, and the streak.
  #drawProgress(c) {
    // Between the buttons and the streak.
    const barWidth = Math.min(360, this.width - BUTTONS_PX - STREAK_PX);
    const x = Math.max(BUTTONS_PX, (this.width - barWidth) / 2);
    drawBar(c, x, 24, barWidth, this.progress, "#ffd23f");
    if (this.streak < STREAK) return;
    c.font = `900 26px ${FONT}`;
    c.textAlign = "right";
    c.textBaseline = "middle";
    c.lineWidth = 6;
    c.lineJoin = "round";
    c.strokeStyle = "#8a3b00";
    c.fillStyle = "#ffd23f";
    c.strokeText(`¡Racha ×${this.streak}!`, this.width - 20, 34);
    c.fillText(`¡Racha ×${this.streak}!`, this.width - 20, 34);
  }
}

// A horizontal bar, filled up to a part from 0 to 1.
export function drawBar(c, x, y, width, part, color) {
  c.fillStyle = "rgb(20 24 50 / 0.55)";
  c.beginPath();
  c.roundRect(x - 4, y - 4, width + 8, 24, 12);
  c.fill();
  if (part <= 0) return;
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, Math.max(16, width * Math.min(1, part)), 16, 8);
  c.fill();
}

export function drawStar(c, x, y, radius, fill, stroke, angle = 0) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? radius * 0.5 : radius;
    const a = angle + (i * Math.PI) / 5 - Math.PI / 2;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 2;
  c.lineJoin = "round";
  c.strokeStyle = stroke;
  c.stroke();
}
