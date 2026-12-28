// The duel: the boss plays a few steps of the song, which appear on the score, and the player
// repeats them to hit it.
import { drawBoss } from "./monsters.js?v=1";
import { drawBar, drawStar, FONT, mix, Scene, SHEET_TOP } from "./scene.js?v=3";

const SHOT_S = 0.35;
const HURT_S = 0.8;
const MAX_SPACE_PX = 24; // between the lines of the staff
const BOSS_PX = 118; // height of the boss at its normal size

export class BossGame extends Scene {
  turn = "boss"; // or "player"
  #phrases = []; // [{ from, to }], indexes of steps
  #until = 0; // the steps from this one on have not been played by the boss yet
  #hit = -Infinity; // time of the last throw at the boss

  set phrases(phrases) {
    this.#phrases = phrases;
  }

  phraseAt(index) {
    return this.#phrases.find(({ from, to }) => index >= from && index < to);
  }

  place(index, results) {
    super.place(index, results);
    this.#until = index;
    this.turn = "boss";
    this.#hit = -Infinity;
  }

  moveTo(index, results) {
    super.moveTo(index, results);
    this.#until = Math.max(index, this.#until);
    if (this.#phrases.some(({ to }) => to === index)) this.#throwStar();
  }

  complete(index, result) {
    super.complete(index, result);
    if (this.phraseAt(index).to === this.current) this.#throwStar();
  }

  #throwStar() {
    this.#hit = performance.now() / 1000;
    this.turn = "boss";
    this.burst(this.#bossX, this.ground - 70, 24, this.#hit + SHOT_S);
  }

  win() {
    super.win();
    this.burst(this.width / 2, this.ground - 150, 60, performance.now() / 1000);
  }

  get #heroX() {
    return this.width * 0.23;
  }

  get #bossX() {
    return this.width * 0.76;
  }

  draw(c, now) {
    const size = Math.min(1.7, Math.max(0.9, this.ground / 520));
    this.sheet.place(SHEET_TOP, this.ground - BOSS_PX * size - 6 - SHEET_TOP, this.width, MAX_SPACE_PX);
    if (this.playing !== null) this.#until = Math.max(this.playing + 1, this.#until);
    else if (this.turn === "player") this.#until = Math.max(this.phraseAt(this.current)?.to ?? 0, this.#until);
    this.drawPaper(c);
    this.drawGround(c);
    this.drawSheet(c, now, this.#until);
    const sinceHit = now - this.#hit - SHOT_S;
    const hurt = sinceHit > 0 && sinceHit < HURT_S;
    c.save();
    c.translate(this.#bossX + (hurt && !this.still ? Math.sin(sinceHit * 45) * 9 * (1 - sinceHit / HURT_S) : 0), this.ground);
    c.scale(size, size * (this.won ? 0.75 : 1));
    drawBoss(c, this.number, this.still ? 0 : now, { singing: this.playing !== null, hurt, beaten: this.won });
    c.restore();
    const left = this.#phrases.filter(({ to }) => to > this.current).length / this.#phrases.length;
    drawBar(c, this.#bossX - 60, this.ground + 5, 120, left, "#ff4d6d");
    this.drawHero(c, now, this.#heroX, this.ground, { scale: size * 0.8 });
    if (!this.won) this.#drawBubble(c, size);

    const flight = (now - this.#hit) / SHOT_S;
    if (flight < 1 && !this.still) {
      const y = this.ground - 50 - Math.sin(flight * Math.PI) * 40;
      drawStar(c, mix(this.#heroX + 40, this.#bossX, flight), y, 26, "#ffd23f", "#c98a00", flight * 9);
    }
    this.drawSparks(c, now);
  }

  // Says whose turn it is.
  #drawBubble(c, size) {
    if (!this.active) return;
    const boss = this.turn === "boss";
    const x = this.width * 0.48;
    const y = this.ground - 82 * size;
    const side = boss ? 1 : -1; // the tail points at who plays
    c.fillStyle = "#fff";
    c.strokeStyle = "#3b3f58";
    c.lineWidth = 3;
    c.lineJoin = "round";
    c.beginPath();
    c.roundRect(x - 80, y - 26, 160, 52, 22);
    c.stroke();
    c.fill();
    c.beginPath();
    c.moveTo(x + side * 72, y - 8);
    c.lineTo(x + side * 100, y + 14);
    c.lineTo(x + side * 72, y + 12);
    c.stroke();
    c.fill();
    c.fillStyle = boss ? "#c01f3a" : "#13692f";
    c.font = `800 24px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(boss ? "Escucha…" : "¡Te toca!", x, y + 1);
  }
}
