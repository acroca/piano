// The characters of the game. To add one, write its name, the stars that unlock it and what it
// looks like: "back" is drawn behind the body and "front" over it. Units: the body is about 60
// wide and 70 high, and (0, 0) is the floor under it.
const INK = "#22253a";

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

function box(c, color, x, y, width, height, radius) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, width, height, radius);
  c.fill();
}

function line(c, color, width, points) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}

export const CHARACTERS = [
  {
    id: "brote",
    name: "Brote",
    stars: 0,
    body: "#37c6a0",
    belly: "#c9f5e4",
    front(c, t) {
      const sway = Math.sin(t * 3) * 0.15;
      line(c, "#2c8f4e", 4, [[0, -70], [0, -82]]);
      ellipse(c, -9, -86, 11, 6, "#5fd35f", 0.5 + sway);
      ellipse(c, 9, -86, 11, 6, "#47b84c", -0.5 + sway);
    },
  },
  {
    id: "trasto",
    name: "Trasto",
    stars: 4,
    body: "#ff8a3c",
    belly: "#fff1dd",
    back(c, t) {
      const wag = Math.sin(t * 5) * 0.15;
      ellipse(c, -36, -28, 20, 11, "#ff8a3c", 0.6 + wag);
      ellipse(c, -47, -36, 9, 7, "#fff1dd", 0.6 + wag);
      shape(c, "#e96f1f", [[-28, -52], [-25, -88], [-4, -66]]);
      shape(c, "#e96f1f", [[28, -52], [25, -88], [4, -66]]);
      shape(c, INK, [[-25, -76], [-25, -88], [-18, -81]]);
      shape(c, INK, [[25, -76], [25, -88], [18, -81]]);
    },
  },
  {
    id: "tuercas",
    name: "Tuercas",
    stars: 10,
    body: "#9fb2cc",
    belly: "#5f7596",
    square: true,
    back(c, t) {
      line(c, "#5f7596", 4, [[0, -68], [0, -84]]);
      ellipse(c, 0, -88, 6, 6, Math.sin(t * 6) > 0 ? "#ff5a5a" : "#ffd23f");
      box(c, "#5f7596", -37, -54, 10, 18, 4);
      box(c, "#5f7596", 27, -54, 10, 18, 4);
    },
    front(c) {
      ellipse(c, -8, -18, 4, 4, "#ffd23f");
      ellipse(c, 8, -18, 4, 4, "#7dff9b");
    },
  },
  {
    id: "golazo",
    name: "Golazo",
    stars: 18,
    body: "#f2c199",
    front(c, t) {
      box(c, "#19a05b", -30, -31, 60, 24, 10);
      box(c, "#fff", -30, -24, 60, 6, 0);
      ellipse(c, 0, -64, 27, 13, "#5a3420");
      ellipse(c, 14, -70, 13, 8, "#5a3420", -0.3);
      const bounce = Math.abs(Math.sin(t * 4)) * 8;
      ellipse(c, 40, -9 - bounce, 10, 10, "#fff");
      ellipse(c, 40, -9 - bounce, 4, 4, INK);
      line(c, INK, 1.5, [[40, -19 - bounce], [40, -9 - bounce], [31, -4 - bounce]]);
      line(c, INK, 1.5, [[40, -9 - bounce], [49, -4 - bounce]]);
    },
  },
  {
    id: "malapata",
    name: "Malapata",
    stars: 28,
    body: "#ffce9e",
    front(c) {
      box(c, "#fff", -30, -28, 60, 20, 9);
      box(c, "#d8374a", -30, -23, 60, 5, 0);
      box(c, "#d8374a", -30, -13, 60, 5, 0);
      line(c, INK, 3, [[-28, -58], [28, -46]]);
      ellipse(c, 11, -45, 9, 9, INK);
      shape(c, INK, [[-40, -60], [-24, -80], [0, -92], [24, -80], [40, -60], [0, -68]]);
      ellipse(c, 0, -78, 5, 5, "#fff");
      line(c, "#fff", 2.5, [[-7, -72], [7, -84]]);
      line(c, "#fff", 2.5, [[7, -72], [-7, -84]]);
    },
  },
  {
    id: "orbita",
    name: "Órbita",
    stars: 40,
    body: "#eef2fa",
    back(c) {
      box(c, "#8894ad", -40, -50, 14, 34, 5);
    },
    front(c) {
      box(c, "#ff7a45", -12, -22, 24, 12, 4);
      c.globalAlpha *= 0.25;
      box(c, "#58b8ff", -26, -63, 52, 34, 17);
      c.globalAlpha *= 4;
      c.strokeStyle = "#8894ad";
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(-26, -63, 52, 34, 17);
      c.stroke();
      line(c, "#fff", 4, [[-17, -53], [-10, -57]]);
    },
  },
  {
    id: "chispas",
    name: "Chispas",
    stars: 55,
    body: "#6a5cff",
    belly: "#ffd98a",
    back(c, t) {
      const flap = Math.sin(t * 7) * 9;
      shape(c, "#ff6fae", [[-20, -42], [-58, -72 - flap], [-54, -44 - flap / 2], [-42, -34], [-22, -26]]);
      shape(c, "#ff6fae", [[20, -42], [58, -72 - flap], [54, -44 - flap / 2], [42, -34], [22, -26]]);
      shape(c, "#ffd23f", [[-22, -60], [-24, -88], [-8, -68]]);
      shape(c, "#ffd23f", [[22, -60], [24, -88], [8, -68]]);
      line(c, "#6a5cff", 9, [[-24, -14], [-40, -8], [-50, -18]]);
      shape(c, "#ff6fae", [[-58, -16], [-52, -32], [-43, -17]]);
    },
    front(c, t) {
      const size = 1 + Math.sin(t * 11) * 0.2;
      ellipse(c, 33, -30, 9 * size, 5 * size, "#ff8a1f");
      ellipse(c, 31, -30, 5 * size, 3 * size, "#ffe45c");
    },
  },
  {
    id: "maestro",
    name: "Rey Maestro",
    stars: 75,
    body: "#ffd23f",
    belly: "#fff3bd",
    back(c, t) {
      const wave = Math.sin(t * 3) * 5;
      shape(c, "#d8374a", [[-22, -46], [22, -46], [36, -4], [-44 - wave, -4]]);
    },
    front(c) {
      shape(c, "#ff9d00", [[-24, -64], [-28, -92], [-12, -78], [0, -98], [12, -78], [28, -92], [24, -64]]);
      for (const x of [-14, 0, 14]) ellipse(c, x, -71, 3.5, 3.5, x ? "#4cc9f0" : "#d8374a");
      line(c, "#fff", 3, [[28, -28], [46, -52]]);
    },
  },
];

// pose: { t, air, dizzy, happy }. "t" is in seconds, "air" is true during a jump.
export function drawCharacter(c, { body, belly, square, back, front }, { t, air = false, dizzy = false, happy = false }) {
  c.save();
  for (const side of [-1, 1]) ellipse(c, side * 14 + (air ? side * 5 : 0), air ? -1 : -5, 11, 6, INK, air ? side * 0.6 : 0);
  back?.(c, t);
  const wave = happy || air ? -1.1 : Math.sin(t * 3) * 0.15;
  for (const side of [-1, 1]) ellipse(c, side * 32, -30 + wave * 9, 6, 11, body, side * (wave - 0.5));
  box(c, body, -30, -70, 60, 64, square ? 12 : 29);
  if (belly) box(c, belly, -17, square ? -26 : -30, 34, square ? 16 : 22, square ? 5 : 11);

  if (dizzy) {
    for (const x of [-11, 11]) {
      line(c, INK, 3, [[x - 5, -50], [x + 5, -40]]);
      line(c, INK, 3, [[x + 5, -50], [x - 5, -40]]);
    }
  } else {
    const blink = t % 3.4 < 0.12 ? 0.15 : 1;
    for (const x of [-11, 11]) {
      ellipse(c, x, -45, 7, 8.5 * blink, "#fff");
      ellipse(c, x + 2, -45, 4, 5 * blink, INK);
    }
  }
  if (happy || air) ellipse(c, 0, -33, 6, 5, "#7a2036");
  else if (dizzy) ellipse(c, 0, -33, 3, 3, "#7a2036");
  else {
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    c.lineCap = "round";
    c.beginPath();
    c.arc(0, -37, 6, 0.2 * Math.PI, 0.8 * Math.PI);
    c.stroke();
  }
  front?.(c, t);
  c.restore();
}
