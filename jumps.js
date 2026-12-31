// The game of the jumps: the character goes from note to note along the score, and waits over the
// one to play.
import { drawStar, mix, Scene, SHEET_TOP } from "./scene.js?v=5";

const HERO_PX = 84; // room for the character over every row
const MAX_SPACE_PX = 26; // between the lines of the staff
const JUMP_S = 0.4;
const DROP_S = 0.55; // falling out of the screen after a wrong note...
const RETURN_S = 0.35; // ...and coming back from above
export const TUMBLE_S = DROP_S + RETURN_S;

export class JumpGame extends Scene {
  #jump = null; // { x, y, start }: where and when the last jump started
  #hero = null; // { x, y }
  #tumble = null; // { x, y, start }: where and when it began to fall

  place(index, results) {
    super.place(index, results);
    this.#jump = null;
    this.#tumble = null;
  }

  moveTo(index, results) {
    super.moveTo(index, results);
    this.#leap();
  }

  // Falls down after a wrong note, and appears again at another step.
  fallTo(index, results) {
    super.moveTo(index, results);
    this.#jump = null;
    if (this.#hero) this.#tumble = { ...this.#hero, start: performance.now() / 1000 };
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
    this.#tumble = null;
    if (this.#hero) this.#jump = { ...this.#hero, start: performance.now() / 1000 };
  }

  draw(c, now) {
    this.sheet.place(SHEET_TOP, this.height - SHEET_TOP - 16, this.width, MAX_SPACE_PX, HERO_PX);
    this.drawPaper(c);
    this.drawSheet(c, now);
    if (this.current >= this.steps.length) this.#drawFlag(c, now);
    if (this.#tumble && now - this.#tumble.start < TUMBLE_S) this.#drawTumble(c, now);
    else this.#drawJump(c, now);
    this.drawSparks(c, now);
  }

  #drawJump(c, now) {
    this.#tumble = null;
    const air = this.#moveHero(now);
    this.drawHero(c, now, this.#hero.x, this.#hero.y, { air });
  }

  #drawTumble(c, now) {
    const { x: fromX, y: fromY, start } = this.#tumble;
    const { x, y } = this.sheet.spot(this.current);
    this.#hero = { x, y };
    const time = now - start;
    if (this.still) {
      this.drawHero(c, now, x, y, { tumbling: true });
    } else if (time < DROP_S) {
      const part = time / DROP_S;
      // A small hop first, and then down out of the screen.
      const down = (this.height + HERO_PX - fromY) * (1.4 * part * part - 0.4 * part);
      this.drawHero(c, now, fromX, fromY + down, { tumbling: true, angle: part * 2 * Math.PI });
    } else {
      const part = (time - DROP_S) / RETURN_S;
      this.drawHero(c, now, x, mix(0, y, part * part), { air: true });
    }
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
