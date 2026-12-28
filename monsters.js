// Draws the monsters that attack the castle and the boss of the duel. (0, 0) is the floor under
// them. "t" is in seconds.
const INK = "#22253a";
const COLORS = ["#ff6b8b", "#8f6bff", "#ff9f40", "#35b8c9", "#9ccc3c"];

function ellipse(c, x, y, rx, ry, color, angle = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
  c.fill();
}

function shape(c, color, points) {
  c.fillStyle = color;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}

// About 60 wide and 60 high. It looks to the left, where the castle is.
export function drawMonster(c, number, t) {
  const color = COLORS[number % COLORS.length];
  const kind = number % 3;
  const step = Math.sin(t * 7 + number);
  ellipse(c, -13, -4 - Math.max(0, step) * 5, 10, 6, INK);
  ellipse(c, 13, -4 - Math.max(0, -step) * 5, 10, 6, INK);
  if (kind === 0) {
    shape(c, "#fff3c4", [[-24, -44], [-30, -68], [-10, -54]]);
    shape(c, "#fff3c4", [[24, -44], [30, -68], [10, -54]]);
  } else if (kind === 1) {
    for (const x of [-18, -6, 6, 18]) shape(c, INK, [[x - 7, -48], [x, -70], [x + 7, -48]]);
  } else {
    ellipse(c, -27, -44, 13, 7, color, 0.6);
    ellipse(c, 27, -44, 13, 7, color, -0.6);
  }
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(-28, -58, 56, 53, [27, 27, 14, 14]);
  c.fill();
  if (kind === 1) {
    ellipse(c, -4, -38, 13, 13, "#fff");
    ellipse(c, -8, -37, 6, 7, INK);
  } else {
    for (const x of [-15, 6]) {
      ellipse(c, x, -38, 8, 9, "#fff");
      ellipse(c, x - 3, -37, 4, 5, INK);
    }
  }
  c.fillStyle = INK;
  c.beginPath();
  c.roundRect(-17, -23, 28, 9, 4);
  c.fill();
  shape(c, "#fff", [[-13, -23], [-9, -16], [-5, -23]]);
  shape(c, "#fff", [[0, -23], [4, -16], [8, -23]]);
}

// About 90 wide and 110 high. singing: with the mouth open. hurt: just hit.
export function drawBoss(c, number, t, { singing, hurt, beaten }) {
  const color = COLORS[(number + 1) % COLORS.length];
  for (const x of [-22, 22]) ellipse(c, x, -5, 17, 8, INK);
  shape(c, "#fff3c4", [[-34, -78], [-58, -112], [-52, -76], [-36, -60]]);
  shape(c, "#fff3c4", [[34, -78], [58, -112], [52, -76], [36, -60]]);
  const wave = singing ? Math.sin(t * 9) * 12 : Math.sin(t * 2) * 3;
  ellipse(c, -48, -42 - wave, 9, 18, color, 0.7);
  ellipse(c, 48, -42 + wave, 9, 18, color, -0.7);
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(-45, -100, 90, 94, [44, 44, 26, 26]);
  c.fill();
  ellipse(c, 0, -28, 29, 19, "rgb(255 255 255 / 0.35)");
  for (const x of [-18, 18]) {
    if (hurt || beaten) {
      c.strokeStyle = INK;
      c.lineWidth = 5;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x - 8, -78);
      c.lineTo(x + 8, -64);
      c.moveTo(x + 8, -78);
      c.lineTo(x - 8, -64);
      c.stroke();
    } else {
      ellipse(c, x, -71, 12, 13, "#fff");
      ellipse(c, x - 4, -70, 6, 7, INK);
      const brow = x < 0 ? 1 : -1;
      shape(c, INK, [[x - 14, -90 - brow * 4], [x + 14, -90 + brow * 4], [x + 14, -83 + brow * 4], [x - 14, -83 - brow * 4]]);
    }
  }
  if (singing) ellipse(c, 0, -46, 14, 11, "#5b1230");
  else {
    c.fillStyle = "#5b1230";
    c.beginPath();
    c.roundRect(-18, -53, 36, 11, 5);
    c.fill();
    if (!beaten) for (const x of [-9, 9]) shape(c, "#fff", [[x - 5, -53], [x, -44], [x + 5, -53]]);
  }
}
