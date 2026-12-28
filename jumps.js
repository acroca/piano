// The game of the jumps: the character goes from note to note along the score, and waits over the
// one to play.
import { drawStar, mix, Scene, SHEET_TOP } from "./scene.js?v=3";

const HERO_PX = 84; // room for the character over every row
const MAX_SPACE_PX = 26; // between the lines of the staff
const JUMP_S = 0.4;

export class JumpGame extends Scene {
  #jump = null; // { x, y, start }: where and when the last jump started
  #hero = null; // { x, y }

  place(index, results) {
    super.place(index, results);
    this.#jump = null;
  }

  moveTo(index, results) {
    super.moveTo(index, results);
    this.#leap();
  }

  complete(index, result) {
    const { x, y } = this.sheet.spot(index);
    super.complete(index, result);
    this.#leap();
    if (result === "clean") this.burst(x, y, 10, performance.now() / 1000);
  }

  win() {
    super.win();
    const { x, y } = this.sheet.spot(this.steps.length);
    this.burst(x, y - 60, 60, performance.now() / 1000);
  }

  #leap() {
    if (this.#hero) this.#jump = { ...this.#hero, start: performance.now() / 1000 };
  }

  draw(c, now) {
    this.sheet.place(SHEET_TOP, this.height - SHEET_TOP - 16, this.width, MAX_SPACE_PX, HERO_PX);
    this.drawPaper(c);
    this.drawSheet(c, now);
    if (this.current >= this.steps.length) this.#drawFlag(c, now);
    const air = this.#moveHero(now);
    this.drawHero(c, now, this.#hero.x, this.#hero.y, { air });
    this.drawSparks(c, now);
  }

  // Returns whether the character is in the air.
  #moveHero(now) {
    const { x, y } = this.sheet.spot(this.current);
    const part = this.#jump && !this.still ? Math.min(1, (now - this.#jump.start) / JUMP_S) : 1;
    if (part === 1) {
      this.#jump = null;
      this.#hero = { x, y };
      return false;
    }
    const { x: fromX, y: fromY } = this.#jump;
    this.#hero = { x: mix(fromX, x, part), y: mix(fromY, y, part) - Math.sin(part * Math.PI) * 38 };
    return true;
  }

  #drawFlag(c, now) {
    const { x: heroX, y } = this.sheet.spot(this.steps.length);
    const x = heroX + 36;
    const wave = this.still ? 0 : Math.sin(now * 4) * 4;
    c.fillStyle = "#3b3f58";
    c.fillRect(x, y - 74, 5, 74);
    c.fillStyle = "#e0483c";
    c.beginPath();
    c.moveTo(x + 4, y - 74);
    c.lineTo(x + 50, y - 58 + wave);
    c.lineTo(x + 4, y - 40);
    c.fill();
    drawStar(c, x + 18, y - 57, 7, "#ffd23f", "#ffd23f");
  }
}
