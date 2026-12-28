// What the games have in common: a canvas that is redrawn all the time, scenery, sparks, the
// progress bar and the character. Each game extends Scene and draws the rest.
import { drawCharacter } from "./characters.js?v=1";

export const HAND_COLORS = { left: "#7a2fb8", right: "#0057b8" };
export const FONT = "-apple-system, system-ui, sans-serif";
export const FALL_S = 0.6; // the stumble after a wrong note
const STREAK = 5; // steps without a mistake that light up the character
const BUTTONS_PX = 380;
const STREAK_PX = 190;
const SPARK_S = 1.1;

const THEMES = [
  { sky: ["#6ec6ff", "#d9f3ff"], sun: "#ffe066", far: "#9bd8a5", near: "#63bd72", top: "#4fb84f", block: "#a8693c" },
  { sky: ["#ffb469", "#ffecc4"], sun: "#fff3b0", far: "#efb980", near: "#de9450", top: "#f2c14e", block: "#bb6a3a" },
  { sky: ["#7fa8e8", "#eaf3ff"], sun: "#ffffff", far: "#c3d6f2", near: "#e8f1fc", top: "#ffffff", block: "#6d8fc0" },
  { sky: ["#1b1450", "#6b3fa0"], sun: "#f5f0ff", far: "#3a2a7a", near: "#2a1d5e", top: "#b06bff", block: "#4a3a8c", stars: true },
  { sky: ["#3d1230", "#e2583e"], sun: "#ffd23f", far: "#6e2340", near: "#4c1733", top: "#ff8f3f", block: "#5e3044" },
];

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
export const mix = (a, b, part) => a + (b - a) * part;

export class Scene {
  character;
  active = false; // whether the game is listening to the player
  canvas;
  theme = THEMES[0];
  steps = [];
  results = [];
  current = 0; // index of the step to play now
  fell = -Infinity; // time of the last mistake
  won = false;
  playing = null; // index of the step that the game plays as an example, or null
  bars = []; // [{ number, from, to }], where from and to are indexes of steps
  #sparks = []; // { x, y, vx, vy, color, start }
  #frame = null;
  #last = 0;

  constructor(canvas) {
    this.canvas = canvas;
  }

  // --- What happens in the game ---

  // describe(note) returns { hand: "left" or "right", label }. number: which level it is.
  setLevel(steps, describe, number) {
    this.theme = THEMES[number % THEMES.length];
    this.steps = steps;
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
    return this.height - 34;
  }

  // The streak of steps played right the first time, up to now.
  get streak() {
    return this.results.length - 1 - this.results.findLastIndex((result) => result !== "clean");
  }

  // --- Drawing ---

  // draw(c, now, elapsed) is what each game adds between the scenery and the progress bar.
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

  // camera: how far the view has moved to the right.
  drawScenery(c, now, camera) {
    const { width, height } = this;
    const { sky, sun, far, near, stars } = this.theme;
    const gradient = c.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, sky[0]);
    gradient.addColorStop(1, sky[1]);
    c.fillStyle = gradient;
    c.fillRect(0, 0, width, height);
    const circle = (x, y, radius) => {
      c.beginPath();
      c.arc(x, y, radius, 0, 2 * Math.PI);
      c.fill();
    };
    if (stars) {
      c.fillStyle = "#fff";
      for (let i = 0; i < 50; i++) circle((i * 197) % width, (i * 83) % (height * 0.7), i % 7 ? 1.2 : 2.2);
    }
    c.fillStyle = sun;
    circle(width * 0.82, height * 0.24, 34);
    if (!stars) {
      c.fillStyle = "rgb(255 255 255 / 0.75)";
      for (let i = 0; i < 5; i++) {
        const span = width + 240;
        const drift = this.still ? 0 : now * 6;
        const x = ((((i * span) / 5 - camera * 0.08 - drift) % span) + span) % span - 120;
        const y = height * (0.12 + ((i * 7) % 5) * 0.06);
        for (const [dx, radius] of [[-26, 15], [0, 23], [27, 16]]) circle(x + dx, y - radius / 3, radius);
      }
    }
    for (const [color, speed, base, size] of [[far, 0.18, 0.62, 46], [near, 0.36, 0.76, 34]]) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, height);
      for (let x = 0; x <= width + 16; x += 16) {
        const at = (x + camera * speed) / 130;
        c.lineTo(x, height * base + Math.sin(at) * size + Math.sin(at * 2.3 + 1) * size * 0.35);
      }
      c.lineTo(width + 16, height);
      c.fill();
    }
  }

  drawGround(c, from, to) {
    c.fillStyle = this.theme.block;
    c.fillRect(from, this.ground, to - from, this.height - this.ground);
    c.fillStyle = this.theme.top;
    c.fillRect(from, this.ground, to - from, 11);
  }

  // The character with its feet at a point. During a stumble it hops towards "forward" pixels.
  drawHero(c, now, x, y, { scale = 0.72, air = false, forward = 16 } = {}) {
    const fall = (now - this.fell) / FALL_S;
    const dizzy = fall < 1;
    if (dizzy && !this.still) {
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
    if (dizzy) c.rotate(Math.sin(fall * Math.PI * 4) * 0.18);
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
    drawBar(c, x, 24, barWidth, this.current / this.steps.length, "#ffd23f");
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
