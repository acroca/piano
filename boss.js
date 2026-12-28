// The duel: the boss plays a few steps of the song and the player repeats them to hit it.
import { drawBoss } from "./monsters.js?v=1";
import { drawBar, drawStar, FONT, mix, Scene } from "./scene.js?v=1";

const PHRASE_STEPS = 4;
const MIN_PHRASE_STEPS = 2;
const SHOT_S = 0.35;
const HURT_S = 0.8;

// Cuts the steps into short phrases to remember: [{ from, to }].
export function splitPhrases(count) {
  const phrases = [];
  for (let from = 0; from < count; from += PHRASE_STEPS) phrases.push({ from, to: Math.min(count, from + PHRASE_STEPS) });
  const last = phrases.at(-1);
  if (phrases.length > 1 && last.to - last.from < MIN_PHRASE_STEPS) {
    phrases.pop();
    phrases.at(-1).to = count;
  }
  return phrases;
}

export class BossGame extends Scene {
  playing = null; // index of the step that the boss plays now
  #phrases = [];
  #number = 0;
  #turn = "boss"; // or "player"
  #hit = -Infinity; // time of the last throw at the boss

  setLevel(steps, describe, number) {
    super.setLevel(steps, describe, number);
    this.#phrases = splitPhrases(steps.length);
    this.#number = number;
  }

  phraseAt(index) {
    return this.#phrases.find(({ from, to }) => index >= from && index < to);
  }

  place(index, results) {
    super.place(index, results);
    this.playing = null;
    this.#turn = "boss";
    this.#hit = -Infinity;
  }

  complete(index, result) {
    super.complete(index, result);
    if (this.phraseAt(index).to !== this.current) return;
    this.#hit = performance.now() / 1000;
    this.#turn = "boss";
    this.burst(this.#bossX, this.ground - 110, 24, this.#hit + SHOT_S);
  }

  set turn(turn) {
    this.#turn = turn;
    this.playing = null;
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
    this.drawScenery(c, now, 0);
    this.drawGround(c, 0, this.width);
    const size = Math.min(1.9, (this.ground - 130) / 125);
    const sinceHit = now - this.#hit - SHOT_S;
    const hurt = sinceHit > 0 && sinceHit < HURT_S;
    c.save();
    c.translate(this.#bossX + (hurt && !this.still ? Math.sin(sinceHit * 45) * 9 * (1 - sinceHit / HURT_S) : 0), this.ground);
    c.scale(size, size * (this.won ? 0.75 : 1));
    drawBoss(c, this.#number, this.still ? 0 : now, { singing: this.playing !== null, hurt, beaten: this.won });
    c.restore();
    const left = this.#phrases.filter(({ to }) => to > this.current).length / this.#phrases.length;
    drawBar(c, this.#bossX - 90, 72, 180, left, "#ff4d6d");
    this.drawHero(c, now, this.#heroX, this.ground, { scale: size * 0.75 });
    if (!this.won) this.#drawPhrase(c, now);

    const flight = (now - this.#hit) / SHOT_S;
    if (flight < 1 && !this.still) {
      const y = this.ground - 80 - Math.sin(flight * Math.PI) * 70;
      drawStar(c, mix(this.#heroX + 40, this.#bossX, flight), y, 26, "#ffd23f", "#c98a00", flight * 9);
    }
    this.drawSparks(c, now);
  }

  // One ball for each step of the phrase: they light up when the boss plays them and turn into
  // stars when the player does.
  #drawPhrase(c, now) {
    const phrase = this.phraseAt(this.current);
    if (!phrase || !this.active) return;
    const boss = this.#turn === "boss";
    const count = phrase.to - phrase.from;
    const x = this.width * 0.48;
    const y = this.ground - Math.min(250, this.height * 0.5);
    const width = Math.max(210, count * 46 + 36);
    c.fillStyle = "rgb(255 253 244 / 0.95)";
    c.beginPath();
    c.roundRect(x - width / 2, y - 34, width, 100, 24);
    c.fill();
    // The tail of the bubble points at who plays.
    const side = boss ? 1 : -1;
    c.beginPath();
    c.moveTo(x + side * (width / 2 - 50), y + 60);
    c.lineTo(x + side * (width / 2 + 6), y + 96);
    c.lineTo(x + side * (width / 2 - 20), y + 56);
    c.fill();
    c.fillStyle = boss ? "#c01f3a" : "#13692f";
    c.font = `800 24px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(boss ? "Escucha…" : "¡Te toca!", x, y - 8);
    for (let i = phrase.from; i < phrase.to; i++) {
      const ballX = x + (i - phrase.from - (count - 1) / 2) * 46;
      if (i < this.current) {
        drawStar(c, ballX, y + 36, 17, "#ffd23f", "#c98a00");
        continue;
      }
      const lit = boss ? i === this.playing : i === this.current;
      c.fillStyle = lit ? (boss ? "#ff4d6d" : "#37b56c") : "#c9cbdc";
      c.beginPath();
      c.arc(ballX, y + 36, lit ? 16 + (this.still ? 0 : Math.sin(now * 8) * 1.5) : 12, 0, 2 * Math.PI);
      c.fill();
    }
  }
}
