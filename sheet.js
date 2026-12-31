// Draws the score of a level like a page of a notebook: the bars stay still, the notes have faces
// and the page turns when all its bars have been played.
import { drawStar, FONT } from "./scene.js?v=5";

const INK = "#22253a";
const LINE = "#3b3f58";
const RED = "#e0483c";
const FADED = "#a9abba";
const GAP = 0.8; // between the two staves, in spaces between lines
const STEM = 3.2;
const HEAD = 0.72; // half the width of a note, in spaces
const MARGIN_PX = 24;
const CLEF = 4.6; // room for the clef, in spaces
const BAR_START = 0.75; // room before the first note of a measure, in columns
const COLUMN = 1.65; // the narrowest column, in spaces
const MAX_STRETCH = 2.2;
const MAX_LINE_BARS = 4;
const ROWS_SPACE_PX = 18; // two rows are drawn only if the notes are at least this big
const ACCIDENTAL = /[♭♯𝄪𝄫]+/u;
const TURN_S = 0.4;
const VALUES = [4, 2, 1, 0.5, 0.25, 0.125]; // in quarter notes

// Outlines from VexFlow (MIT), with y upwards. "line" is where they go, from the lowest line.
const OUTLINE_SCALE = 0.00288;
const CLEFS = {
  treble: { line: 1, path: new Path2D("M488 1499C490 1500 492 1500 495 1500C507 1500 521 1490 541 1465C622 1372 679 1210 679 1078C679 1068 677 1060 677 1050C668 893 604 764 477 642L443 609L431 596L431 592L438 562L449 508L460 458C475 390 481 355 481 355C481 355 481 355 481 355C481 355 485 355 490 356C495 356 511 358 528 358C540 358 552 356 558 356C699 338 808 237 839 95C845 72 847 47 847 22C847 -113 766 -242 631 -303C623 -308 620 -309 620 -309L620 -310C620 -310 626 -333 631 -359L646 -435L660 -496C668 -535 672 -563 672 -588C672 -610 669 -630 664 -653C630 -792 509 -875 383 -875C321 -875 257 -855 201 -810C151 -768 129 -730 129 -680C129 -592 200 -530 274 -530C300 -530 326 -538 351 -553C393 -582 412 -626 412 -669C412 -735 366 -800 287 -805L279 -805L285 -809C318 -823 351 -830 383 -830C464 -830 540 -789 586 -718C612 -678 626 -631 626 -584C626 -566 623 -548 619 -528C619 -526 616 -510 612 -495C590 -387 577 -324 577 -324C577 -324 577 -324 577 -324C575 -324 571 -324 568 -326C558 -328 537 -333 528 -334C506 -337 485 -338 465 -338C269 -338 87 -206 24 -11C8 41 -1 93 -1 145C-1 249 32 351 96 442C166 541 236 626 322 714L352 745L345 782L332 843L315 921C310 950 304 978 303 984C298 1017 295 1049 295 1082C295 1208 336 1329 413 1426C436 1456 477 1496 488 1499M549 1301C547 1301 544 1301 541 1301C500 1301 447 1263 411 1207C374 1152 355 1079 355 1004C355 984 356 963 359 942C362 927 363 917 371 881L385 818C389 799 392 784 392 782L392 782C393 782 424 816 434 828C534 941 594 1060 607 1165C608 1175 608 1183 608 1193C608 1224 604 1254 597 1270C589 1286 571 1299 549 1301M398 528C396 542 393 553 393 555C393 555 393 555 392 555C390 555 347 505 317 470C266 408 212 334 190 298C148 227 127 148 127 70C127 19 137 -30 155 -77C209 -216 333 -303 468 -303C484 -303 502 -302 519 -299C541 -295 568 -287 568 -284L568 -284C568 -284 566 -274 563 -263L534 -120L511 -13L496 61L480 133C472 176 469 187 469 187C469 187 469 188 468 188C462 188 430 172 416 162C364 126 337 69 337 13C337 -40 363 -93 413 -124C424 -131 428 -137 428 -144C428 -145 428 -148 428 -149C426 -161 419 -166 409 -166C405 -166 400 -165 394 -162C302 -122 240 -27 240 77L240 77C240 197 315 301 430 342L436 344L426 394L398 528M548 194C540 195 532 195 526 195C524 195 521 195 519 195L514 195L518 177L539 79L552 15L566 -48L594 -187L605 -240C609 -254 611 -266 612 -266C612 -266 612 -266 612 -266C613 -266 630 -256 641 -248C692 -212 730 -156 744 -98C749 -79 751 -59 751 -40C751 76 665 181 548 194") },
  bass: { line: 3, path: new Path2D("M307 349C315 351 323 351 332 351C367 351 408 347 443 340C607 306 720 195 741 47C743 31 744 16 744 0C744 -90 713 -206 660 -303C534 -531 304 -695 28 -755C23 -755 19 -756 14 -756C4 -756 -1 -750 -1 -741C-1 -731 1 -728 21 -720C337 -601 548 -344 567 -56C568 -41 568 -24 568 -11C568 129 525 233 442 285C406 308 367 319 325 319C232 319 137 266 93 177C91 170 84 155 84 154C84 154 84 154 84 154C84 154 85 155 88 156C110 170 134 177 159 177C194 177 231 162 257 134C281 108 294 73 294 41C294 -24 246 -90 171 -97C166 -97 161 -98 156 -98C73 -98 6 -22 6 74C6 76 6 79 6 80C10 223 141 340 307 349M839 215C841 216 842 216 845 216C852 216 860 215 862 213C887 206 899 184 899 163C899 145 890 127 872 117C865 112 856 111 847 111C833 111 818 117 808 130C800 140 796 151 796 162C796 187 812 212 839 215M839 -112C841 -112 842 -112 845 -112C852 -112 860 -113 862 -115C887 -122 899 -144 899 -165C899 -183 890 -201 872 -210C865 -215 856 -217 847 -217C833 -217 818 -210 808 -198C800 -188 796 -177 796 -165C796 -140 812 -116 839 -112") },
};
const RESTS = {
  4: { line: 3, path: new Path2D("M0 -87L0 0L223 0L447 0L447 -87L447 -174L223 -174L0 -174L0 -87") },
  2: { line: 2, path: new Path2D("M0 86L0 173L223 173L447 173L447 86L447 0L223 0L0 0L0 86") },
  1: { line: 2, path: new Path2D("M49 505C50 505 51 506 53 506C58 506 62 503 70 496C73 492 78 488 81 485L96 473L111 459L122 449L134 438L182 396L255 330C292 298 292 298 292 291L292 290L292 284L283 270C234 197 209 113 209 36C209 -44 235 -119 288 -170C295 -179 299 -181 299 -184C300 -187 300 -188 300 -191C300 -199 294 -206 285 -206C283 -206 281 -206 280 -206C270 -202 259 -201 247 -201C223 -201 197 -208 176 -222C136 -249 114 -292 114 -340C114 -384 134 -433 172 -471C182 -481 185 -487 185 -492C185 -496 183 -499 181 -502C176 -505 174 -508 171 -508C166 -508 160 -503 152 -498C65 -428 12 -352 0 -284C0 -278 0 -270 0 -260C0 -252 0 -242 1 -238C16 -177 73 -140 148 -140C167 -140 189 -142 209 -148C212 -148 215 -149 215 -149C215 -149 215 -149 215 -149L215 -149C215 -148 209 -142 201 -136L157 -97L96 -41C21 24 17 29 17 34C17 36 17 36 17 37C17 37 17 38 17 38C17 44 17 44 25 56C81 131 110 219 110 298C110 367 88 431 46 474C40 480 38 487 38 491C38 498 42 502 49 505") },
  0.5: { line: 2, path: new Path2D("M88 302C93 302 98 303 103 303C149 303 191 270 202 224C204 216 205 208 205 199C205 173 196 147 178 129L175 126L182 127C236 142 284 190 307 249C308 254 311 258 313 259C317 265 323 267 329 267C340 267 349 259 349 247C349 242 204 -258 201 -263C197 -270 190 -273 182 -273C174 -273 166 -269 163 -260C161 -259 161 -258 161 -256C161 -248 170 -220 217 -59C247 43 272 127 272 129C272 129 272 129 272 129C272 129 268 126 264 122C227 94 183 80 140 80C102 80 65 91 36 115C10 136 0 165 0 194C0 244 32 292 88 302") },
  0.25: { line: 2, path: new Path2D("M189 302C193 302 198 303 204 303C250 303 292 270 303 224C304 216 306 208 306 199C306 173 296 147 279 129L276 126L281 127C337 142 385 190 408 249C409 254 412 258 412 259C417 265 423 267 430 267C441 267 450 259 450 247C450 242 204 -599 200 -605C197 -612 190 -616 182 -616C174 -616 166 -610 163 -602C161 -601 161 -601 161 -598C161 -589 170 -562 217 -402C247 -298 272 -213 272 -213C272 -213 272 -213 272 -213C272 -213 268 -216 264 -219C227 -247 182 -262 140 -262C102 -262 65 -249 36 -226C12 -206 0 -176 0 -145C0 -124 5 -104 17 -84C38 -54 70 -38 103 -38C137 -38 172 -56 191 -91C201 -106 205 -124 205 -141C205 -167 196 -194 178 -212L175 -215L182 -213C236 -198 284 -151 307 -93C308 -88 372 127 372 129C372 129 372 129 372 129C372 129 368 126 364 122C328 94 283 80 240 80C202 80 166 91 137 115C111 136 99 165 99 194C99 244 133 292 189 302") },
};

// The written value of a duration: { value, dots }. A triplet is written as the next value.
function written(beats) {
  const near = (a, b) => Math.abs(a - b) < 0.02;
  const triplet = VALUES.find((value) => near(value, beats * 1.5));
  const dotted = VALUES.find((value) => near(value * 1.5, beats));
  if (dotted) return { value: dotted, dots: 1 };
  return { value: triplet ?? VALUES.find((value) => value <= beats + 0.02) ?? 0.125, dots: 0 };
}

export class Sheet {
  #steps; // [{ start, notes }]
  #extras; // rests and the notes that continue a tie
  #staves; // [{ hand, clef, low, high }], from top to bottom. low and high are lines, from 0
  #units; // height of the staves, in spaces between lines
  #bars; // [{ measures: [{ start, number, columns, size }], size }]
  #lines = []; // [{ bars, unit }], the rows of all the pages
  #rows = 1; // in a page
  #places = new Map(); // start → { line, x }, for every column
  #layout = ""; // what the last layout was made for
  #page = null;
  #turn = null; // { from, start }
  #open; // whether it is only an empty staff, for loose notes

  // notes and extras: { start, hand, line, clef, name, written }. A rest is an extra without name.
  // bars: [{ measures: [{ start, number }] }]. A bar can have the notes before it as a measure.
  constructor(steps, extras, bars, end, { open = false } = {}) {
    this.#open = open;
    this.#steps = steps;
    const notes = steps.flatMap((step) => step.notes);
    const sounding = (rest) => notes.some((n) => n.hand === rest.hand && n.start < rest.start + rest.written && n.start + n.beats > rest.start + 0.01);
    this.#extras = extras.filter((extra) => extra.name || !sounding(extra));
    this.#staves = ["right", "left"]
      .map((hand) => ({ hand, notes: [...notes, ...this.#extras.filter((extra) => extra.name)].filter((note) => note.hand === hand) }))
      .filter((staff) => staff.notes.length)
      .map(({ hand, notes: own }) => {
        const all = own.map((note) => note.line);
        return { hand, clef: own[0].clef, low: Math.min(-1.4, Math.min(...all) - 1), high: Math.max(5.4, Math.max(...all) + 1) };
      });
    this.#units = this.#staves.reduce((sum, { low, high }) => sum + high - low, 0) + GAP * (this.#staves.length - 1);
    const starts = [...bars.flatMap((bar) => bar.measures.map((m) => m.start)), end];
    this.#bars = bars.map((bar) => {
      const measures = bar.measures.map((measure) => {
        const until = starts[starts.indexOf(measure.start) + 1];
        const columns = this.#columns(measure.start, until);
        return { ...measure, columns, size: BAR_START + columns.reduce((sum, { size }) => sum + size, 0) };
      });
      return { measures, size: measures.reduce((sum, { size }) => sum + size, 0) };
    });
  }

  // The moments of a measure where something is written, with room according to their length.
  #columns(from, until) {
    const things = [...this.#steps.flatMap((step) => step.notes), ...this.#extras].filter(({ start }) => start >= from && start < until);
    const starts = [...new Set(things.map(({ start }) => start))].sort((a, b) => a - b);
    return starts.map((start, i) => {
      const here = things.filter((thing) => thing.start === start);
      const next = starts[i + 1] ?? until;
      const beats = next < Infinity ? next - start : Math.max(...here.map((thing) => thing.written));
      const accidental = here.some(({ name }) => name && ACCIDENTAL.test(name));
      return { start, size: Math.min(2, Math.max(0.95, 1 + 0.35 * Math.log2(beats / 0.5))) + (accidental ? 0.35 : 0) };
    });
  }

  // Puts the sheet in a part of the canvas. headroom: free pixels over every row.
  place(top, height, width, maxSpace, headroom = 0) {
    const layout = [top, height, width].join();
    if (layout === this.#layout) return;
    this.#layout = layout;
    const spaceFor = (rows) => Math.min(maxSpace, (height / rows - headroom) / this.#units);
    this.#rows = spaceFor(2) >= ROWS_SPACE_PX ? 2 : 1;
    this.space = spaceFor(this.#rows);
    this.width = width;
    this.#breakLines(width - MARGIN_PX * 2 - CLEF * this.space);
    if (this.#lines.length === 1 && this.#rows === 2) {
      this.#rows = 1;
      this.space = spaceFor(1);
      this.#breakLines(width - MARGIN_PX * 2 - CLEF * this.space);
    }
    this.rowHeight = headroom + this.#units * this.space;
    this.top = top + (height - this.rowHeight * this.#rows) / 2 + headroom;
    this.#turn = null;
    this.#page = null;
    this.#places.clear();
    this.#lines.forEach(({ bars, unit }, line) => {
      let x = MARGIN_PX + CLEF * this.space;
      for (const measure of bars.flatMap((bar) => bar.measures)) {
        measure.x = x;
        x += BAR_START * unit;
        for (const { start, size } of measure.columns) {
          this.#places.set(start, { line, x });
          x += size * unit;
        }
      }
      this.#lines[line].end = x;
    });
  }

  #breakLines(room) {
    const narrowest = COLUMN * this.space;
    const sizeOf = (bars) => bars.reduce((sum, { size }) => sum + size, 0);
    this.#lines = [];
    for (const bar of this.#bars) {
      const last = this.#lines.at(-1);
      if (last && last.bars.length < MAX_LINE_BARS && (sizeOf(last.bars) + bar.size) * narrowest <= room) last.bars.push(bar);
      else this.#lines.push({ bars: [bar] });
    }
    for (const line of this.#lines) line.unit = Math.min(room / sizeOf(line.bars), narrowest * MAX_STRETCH);
  }

  // The right side of the clef.
  get left() {
    return MARGIN_PX + CLEF * this.space;
  }

  // Loose notes, on an open sheet.
  noteY({ hand, line }) {
    return this.#bottomOf(hand) - line * this.space;
  }

  drawNote(c, x, note, { face, hop = 0, glow = false, now = 0 }) {
    const bottom = this.#bottomOf(note.hand);
    if (glow) this.#drawGlow(c, x, { notes: [note] }, { [note.hand]: bottom }, now);
    this.#drawLedgers(c, x, bottom, note.line, note.line);
    c.save();
    c.translate(0, -hop);
    this.#drawVoices(c, x, bottom, [note], face === "singing" ? RED : INK, face, false);
    c.restore();
  }

  #bottomOf(hand) {
    let y = this.top;
    for (const staff of this.#staves) {
      if (staff.hand === hand) return y + staff.high * this.space;
      y += (staff.high - staff.low + GAP) * this.space;
    }
  }

  // Where a step is on its page: { x, y }, with y at the top of its row. After the last step, the
  // place next to it.
  spot(index) {
    const { line, x } = this.#places.get(this.#steps[Math.min(index, this.#steps.length - 1)].start);
    const y = this.top + (line % this.#rows) * this.rowHeight;
    if (index < this.#steps.length) return { x, y };
    return { x: Math.min(this.width - 100, x + Math.max(80, this.space * 4)), y };
  }

  // now: the time. current: the step to play. results: of the steps before it. until: the steps
  // from this one on are not shown yet.
  draw(c, now, { current, results, until = Infinity, still }) {
    const { line } = this.#places.get(this.#steps[Math.min(current, this.#steps.length - 1)].start);
    const page = Math.floor(line / this.#rows);
    if (this.#page !== null && page !== this.#page && !still) this.#turn = { from: this.#page, start: now };
    this.#page = page;
    const part = this.#turn ? Math.min(1, (now - this.#turn.start) / TURN_S) : 1;
    const state = { current, results, until, still, now };
    if (part === 1) {
      this.#turn = null;
      this.#drawPage(c, page, state);
      return;
    }
    const slide = (1 - (1 - part) ** 2) * this.width * Math.sign(page - this.#turn.from);
    for (const [shown, x] of [[this.#turn.from, -slide], [page, this.width * Math.sign(page - this.#turn.from) - slide]]) {
      c.save();
      c.translate(x, 0);
      this.#drawPage(c, shown, state);
      c.restore();
    }
  }

  #drawPage(c, page, state) {
    for (let row = 0; row < this.#rows; row++) {
      const line = page * this.#rows + row;
      if (!this.#lines[line]) continue;
      let y = this.top + row * this.rowHeight;
      const bottoms = {};
      for (const { hand, low, high } of this.#staves) {
        bottoms[hand] = y + high * this.space;
        y += (high - low + GAP) * this.space;
      }
      this.#drawStaves(c, this.#lines[line], bottoms);
      this.#drawLineNotes(c, line, bottoms, state);
    }
  }

  // Lines drawn by hand, clefs, bar lines and bar numbers.
  #drawStaves(c, { bars, end }, bottoms) {
    const { space } = this;
    const right = this.#open ? this.width - MARGIN_PX : Math.min(this.width - MARGIN_PX, end);
    c.lineCap = "round";
    c.strokeStyle = LINE;
    c.lineWidth = Math.max(1.4, space * 0.085);
    for (const { hand, clef } of this.#staves) {
      for (let line = 0; line < 5; line++) {
        const y = bottoms[hand] - line * space;
        c.beginPath();
        for (let x = MARGIN_PX; x < right; x += 10) c.lineTo(x, y + Math.sin(x * 0.05 + line * 2) * 0.8);
        c.lineTo(right, y);
        c.stroke();
      }
      if (CLEFS[clef]) this.#drawOutline(c, CLEFS[clef], MARGIN_PX + space * 0.6, bottoms[hand], INK);
    }
    if (this.#open) return;
    const hands = this.#staves.map(({ hand }) => hand);
    const top = bottoms[hands[0]] - 4 * space;
    const bottom = bottoms[hands.at(-1)];
    const barLine = (x) => {
      c.beginPath();
      c.moveTo(x, top);
      c.lineTo(x + 0.8, bottom);
      c.stroke();
    };
    c.font = `800 ${Math.max(14, space * 0.65)}px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    bars.flatMap((bar) => bar.measures).forEach(({ x, number }, i) => {
      c.strokeStyle = LINE;
      if (i) barLine(x);
      c.fillStyle = RED;
      if (number > 0) c.fillText(number, x, top - space * 0.45);
    });
    barLine(right);
  }

  #drawLineNotes(c, line, bottoms, { current, results, until, still, now }) {
    const shownUntil = this.#steps[until]?.start ?? Infinity;
    const place = (start) => {
      const spot = this.#places.get(start);
      return spot?.line === line ? spot.x : null;
    };
    for (const extra of this.#extras) {
      const x = place(extra.start);
      if (x === null || extra.start >= shownUntil) continue;
      const bottom = bottoms[extra.hand];
      if (extra.name) this.#drawTied(c, x, bottom, extra);
      else this.#drawRest(c, x, bottom, extra.written);
    }
    this.#steps.forEach((step, index) => {
      const x = place(step.start);
      if (x === null || index >= until) return;
      const isNow = index === current;
      if (isNow) this.#drawGlow(c, x, step, bottoms, still ? 0 : now);
      const face = isNow ? "singing" : index < current ? "happy" : "waiting";
      const color = isNow ? RED : results[index] === "skipped" && index < current ? FADED : INK;
      for (const { hand } of this.#staves) {
        const own = step.notes.filter((note) => note.hand === hand);
        this.#drawVoices(c, x, bottoms[hand], own, color, face);
        const lowest = Math.min(...own.map((note) => note.line));
        if (index < current && results[index] === "clean" && own.length && hand === this.#lastHand(step)) {
          drawStar(c, x - this.space * 0.75, bottoms[hand] - (lowest - 0.85) * this.space, this.space * 0.27, "#ffd23f", "#c98a00");
        }
      }
    });
  }

  #lastHand(step) {
    return this.#staves.findLast(({ hand }) => step.notes.some((note) => note.hand === hand)).hand;
  }

  #drawGlow(c, x, step, bottoms, now) {
    const radius = this.space * (1.9 + 0.12 * Math.sin(now * 5));
    for (const { hand, line } of step.notes) {
      const y = bottoms[hand] - line * this.space;
      const glow = c.createRadialGradient(x, y, this.space * 0.2, x, y, radius);
      glow.addColorStop(0, "rgb(255 210 40 / 0.9)");
      glow.addColorStop(1, "rgb(255 210 40 / 0)");
      c.fillStyle = glow;
      c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  // Notes with different lengths need their own stems, in opposite directions.
  #drawVoices(c, x, bottom, notes, color, face, ledgers = true) {
    const lengths = [...new Set(notes.map((note) => note.written))];
    const voices = lengths.map((length) => notes.filter((note) => note.written === length).sort((a, b) => a.line - b.line));
    voices.sort((a, b) => b.at(-1).line - a.at(-1).line);
    voices.forEach((voice, i) => {
      const up = voices.length > 1 ? i === 0 : voice[0].line + voice.at(-1).line < 4;
      this.#drawChord(c, x, bottom, voice, up, color, face, ledgers);
    });
  }

  #drawChord(c, x, bottom, notes, up, color, face, ledgers) {
    const { space } = this;
    const yOf = (line) => bottom - line * space;
    const lowest = notes[0].line;
    const highest = notes.at(-1).line;
    const { value, dots } = written(notes[0].written);
    if (ledgers) this.#drawLedgers(c, x, bottom, lowest, highest);

    const side = up ? 1 : -1;
    c.strokeStyle = color;
    if (value < 4) {
      const stemX = x + side * space * (HEAD - 0.08);
      const end = yOf(up ? highest + STEM : lowest - STEM);
      c.lineWidth = Math.max(2, space * 0.15);
      c.beginPath();
      c.moveTo(stemX, yOf(up ? lowest : highest));
      c.lineTo(stemX, end);
      for (let flag = 0; value < 1 / 2 ** flag; flag++) {
        const y = end + side * flag * space * 0.75;
        c.moveTo(stemX, y);
        c.quadraticCurveTo(stemX + space * 0.15, y + side * space * 0.7, stemX + space * 0.8, y + side * space * 1.3);
      }
      c.stroke();
    }
    let previous = null; // the line of the head before, unless that one was moved aside
    for (const { line, name } of notes) {
      const aside = previous !== null && line - previous < 1;
      const headX = aside ? x + side * space * HEAD * 1.9 : x;
      this.#drawHead(c, headX, yOf(line), value >= 2, color, face);
      this.#drawAccidental(c, x, yOf(line), name, color);
      if (dots) {
        c.fillStyle = color;
        c.beginPath();
        // Over the line, where it can be seen.
        c.arc(headX + space * 1.15, yOf(Number.isInteger(line) ? line + 0.4 : line), space * 0.15, 0, 2 * Math.PI);
        c.fill();
      }
      previous = aside ? null : line;
    }
  }

  #drawLedgers(c, x, bottom, lowest, highest) {
    const { space } = this;
    c.strokeStyle = LINE;
    c.lineWidth = Math.max(1.4, space * 0.085);
    c.beginPath();
    const ledger = (line) => {
      c.moveTo(x - space * 1.05, bottom - line * space);
      c.lineTo(x + space * 1.05, bottom - line * space);
    };
    for (let line = -1; line >= lowest; line--) ledger(line);
    for (let line = 5; line <= highest; line++) ledger(line);
    c.stroke();
  }

  #drawAccidental(c, x, y, name, color) {
    const accidental = name.match(ACCIDENTAL)?.[0];
    if (!accidental) return;
    c.fillStyle = color;
    c.font = `700 ${this.space * 1.7}px ${FONT}`;
    c.textAlign = "right";
    c.textBaseline = "middle";
    c.fillText(accidental, x - this.space * 0.85, y);
  }

  // A head with a face: "waiting", "singing" (the one to play) or "happy" (already played).
  #drawHead(c, x, y, hollow, color, face) {
    const s = this.space;
    c.save();
    c.translate(x, y);
    c.rotate(-0.22);
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(0, 0, s * HEAD, s * 0.55, 0, 0, 2 * Math.PI);
    c.fill();
    if (hollow) {
      c.fillStyle = "#fff";
      c.beginPath();
      c.ellipse(0, 0, s * 0.55, s * 0.38, 0, 0, 2 * Math.PI);
      c.fill();
    }
    c.restore();
    const line = hollow ? INK : "#fff";
    c.strokeStyle = line;
    c.lineWidth = s * 0.085;
    const arc = (cx, cy, radius, from, to) => {
      c.beginPath();
      c.arc(cx, cy, radius, from, to);
      c.stroke();
    };
    for (const side of [-1, 1]) {
      const eyeX = x + side * s * 0.23;
      if (face === "happy") {
        arc(eyeX, y - s * 0.03, s * 0.12, Math.PI, 0);
        continue;
      }
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(eyeX, y - s * 0.09, s * 0.155, 0, 2 * Math.PI);
      c.fill();
      c.fillStyle = INK;
      c.beginPath();
      c.arc(eyeX, y - s * 0.07, s * 0.085, 0, 2 * Math.PI);
      c.fill();
    }
    if (face === "happy") arc(x, y + s * 0.1, s * 0.15, 0.1 * Math.PI, 0.9 * Math.PI);
    else if (face === "singing") {
      c.fillStyle = line;
      c.beginPath();
      c.ellipse(x, y + s * 0.24, s * 0.12, s * 0.14, 0, 0, 2 * Math.PI);
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(x - s * 0.11, y + s * 0.23);
      c.lineTo(x + s * 0.11, y + s * 0.23);
      c.stroke();
    }
  }

  // A note that is held from the one before: it isn't struck, so it has no face.
  #drawTied(c, x, bottom, { start, line, written: beats, tiedTo }) {
    const { space } = this;
    const y = bottom - line * space;
    const { value } = written(beats);
    this.#drawLedgers(c, x, bottom, line, line);
    c.strokeStyle = c.fillStyle = FADED;
    c.lineWidth = space * 0.15;
    c.beginPath();
    c.ellipse(x, y, space * 0.6, space * 0.42, -0.22, 0, 2 * Math.PI);
    if (value < 2) c.fill();
    c.stroke();
    const from = this.#places.get(tiedTo);
    const left = from?.line === this.#places.get(start).line ? from.x : x - space * 2;
    c.lineWidth = space * 0.1;
    c.beginPath();
    c.moveTo(left + space * 0.5, y + space * 0.7);
    c.quadraticCurveTo((left + x) / 2, y + space * 1.5, x - space * 0.5, y + space * 0.7);
    c.stroke();
  }

  #drawRest(c, x, bottom, beats) {
    const { value, dots } = beats === 3 ? { value: 4, dots: 0 } : written(beats);
    const rest = RESTS[value] ?? RESTS[0.25];
    this.#drawOutline(c, rest, x - this.space * 0.5, bottom, INK);
    if (!dots) return;
    c.fillStyle = INK;
    c.beginPath();
    c.arc(x + this.space * 0.9, bottom - 2.4 * this.space, this.space * 0.14, 0, 2 * Math.PI);
    c.fill();
  }

  #drawOutline(c, { path, line }, x, bottom, color) {
    c.save();
    c.translate(x, bottom - line * this.space);
    c.scale(OUTLINE_SCALE * this.space, -OUTLINE_SCALE * this.space);
    c.fillStyle = color;
    c.fill(path);
    c.restore();
  }
}
