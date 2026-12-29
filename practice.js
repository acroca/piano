import { ChordListener, HISTORY_SIZE } from "./listener.js?v=3";
import { Follower, TOGETHER_S } from "./follower.js?v=7";
import { FallingNotes } from "./falling.js?v=1";
import { BossGame } from "./boss.js?v=4";
import { CastleGame } from "./castle.js?v=3";
import { JumpGame } from "./jumps.js?v=1";
import { showCard, showMap, unlocked } from "./map.js?v=1";
import { barStarts, splitBars, splitLevels, splitPhrases, Stars, starsFor } from "./progress.js?v=3";
import { Keyboard } from "./keyboard.js?v=2";
import { MidiInput, midiSupported } from "./midi.js?v=1";
import { Score, midiName } from "./score.js?v=4";
import { Sheet } from "./sheet.js?v=1";
import { Synth } from "./synth.js?v=1";
import { listSongs, readSong, saveSong, songFromLink } from "./songs.js?v=3";

const COLORS = { clean: "#13812f", corrected: "#c25a00", skipped: "#9a9aa0" };
const LEVEL_SAMPLES = 2048;
const CARD_DELAY_MS = 1500; // the character celebrates before the card with the stars
const DEMO_DELAY_MS = 500;
const DEMO_BEAT_S = 0.6;
const DEMO_MAX_NOTE_S = 1.2; // longer notes and rests are cut, so that the wait is short
const BOSS_PAUSE_MS = 1300; // between a hit and the next phrase
const ECHO_MS = 500; // the microphone still hears the last note of an example for a while
const LOST_MISTAKES = 4; // wrong attacks in a row before the game helps
const MANY_MISTAKES = 7; // same, if the last ones may be the beginning of the level
const BOSS_HINT_MS = 9000; // without playing, before the boss shows the next key
const WRONG_SHOWN_S = 1.5; // a wrong key stays on screen this long before reporting missing ones

const $ = (id) => document.getElementById(id);
const score = new Score($("score"));
const keyboard = new Keyboard($("keyboard"));
const falling = new FallingNotes($("falling"), keyboard, (index) => goTo(index));
const games = { platforms: new JumpGame($("level")), castle: new CastleGame($("level")), boss: new BossGame($("level")) };
const GAME_HELP = {
  platforms: "Toca la nota que brilla para saltar hasta la meta.",
  castle: "Lee la nota que brilla y tócala antes de que llegue el monstruo.",
  boss: "Escucha lo que toca el jefe y repítelo para vencerlo.",
};
const synth = new Synth();
const stars = new Stars(gameStorage());

let hand = "both";
let view = ["score", "falling"].includes(remembered("view")) ? remembered("view") : "game";
let gameName = remembered("game") in games ? remembered("game") : "platforms";
let game = games[gameName];
let hinted = false; // whether the keys of the current step are shown in the castle and the duel
let demoing = false; // while the game plays an example, the player is not heard
let demoTimer;
let hintTimer;
let mistakes = 0; // wrong attacks since the last right step
let guidedUntil = 0; // after helping, the keys are shown up to this step
let bars = []; // where the bars of the song start, in beats
let levels = []; // of the game, for this song and hand
let level = null; // the one being played, or null on the map
let cardTimer; // shows the card at the end of a level
let steps = [];
let results = []; // for each step: "clean", "corrected", "skipped" or undefined
let follower = new Follower([]);
let anyOctave = true; // accept the right notes in other octaves
let listening = null; // null, "microphone" or "midi"
let audio = null; // while using the microphone: { context, stream, analyser, samples, listener }
let midi = null; // a MidiInput, once the player has allowed it
let useMidi = true;
let lastWrong = -Infinity; // time of the last wrong MIDI key
let missingTimer; // reports the missing notes of a chord if they don't arrive in time
let minLevel = -60;

// --- Songs ---

$("songs").addEventListener("change", () => openSong($("songs").value));

$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  $("file").value = "";
  if (file) await addSong(await readSong(file));
});

function fillSongs(selected) {
  $("songs").replaceChildren(...listSongs().map(({ id, title }) => new Option(title, id, false, id === selected)));
}

// Shows a new score and keeps it on this device for the next visits.
async function addSong(content) {
  if (!(await showSong(content))) return;
  const id = saveSong(score.title, content);
  if (id === null) setStatus("No queda espacio para guardar esta partitura. Tendrás que abrirla otra vez la próxima vez.", "bad");
  fillSongs(id);
  if (view === "game") drawMap(); // now with its title
}

async function openSong(id) {
  const song = listSongs().find((s) => s.id === id) ?? listSongs()[0];
  fillSongs(song.id);
  remember("last-song", song.id);
  await showSong(song.content ?? (await (await fetch(song.url)).text()));
}

async function showSong(content) {
  stop("");
  try {
    await score.load(content);
  } catch (error) {
    console.error(error);
    setStatus("No se ha podido leer la partitura. Tiene que ser un archivo MusicXML (.musicxml, .xml o .mxl).", "bad");
    return false;
  }
  $("hands").hidden = score.staves.length !== 2;
  if ($("hands").hidden) hand = "both";
  $("legend").hidden = $("hands").hidden;
  keyboard.setRange(score.notes.map((n) => n.midi));
  level = null;
  restart();
  return true;
}

// Small choices kept for the next visit. In private browsing they just aren't remembered.
function remember(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function remembered(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Some browsers forbid even looking at localStorage. Then the stars last until the page is closed.
function gameStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// --- Game, score or falling notes ---

for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => {
    remember("view", button.dataset.view);
    setView(button.dataset.view);
  });
}

// The game and the falling notes cover the score, which stays drawn underneath: it can't be drawn while hidden.
function setView(newView) {
  const changesSteps = score.notes && newView !== view && [newView, view].includes("game");
  view = newView;
  level = null;
  for (const button of document.querySelectorAll("[data-view]")) button.setAttribute("aria-pressed", button.dataset.view === view);
  document.body.classList.toggle("falling", view === "falling");
  $("falling").hidden = view !== "falling";
  document.body.classList.toggle("game", view === "game");
  $("game").hidden = view !== "game";
  $("scroll").inert = view !== "score";
  updateKeyboard();
  stopDemo();
  game.running = false; // it runs only during a level
  if (changesSteps) restart(); // a level has only some of the steps
}

// The falling notes need the keyboard to fall on.
function updateKeyboard() {
  $("piano").hidden = view !== "falling" && !$("show-keyboard").checked;
}

// --- Following the score ---

for (const button of document.querySelectorAll("[data-hand]")) {
  button.addEventListener("click", () => {
    hand = button.dataset.hand;
    level = null; // each hand has its own levels
    restart();
  });
}
$("restart").addEventListener("click", restart);
$("skip").addEventListener("click", skip);
$("score").addEventListener("click", (event) => {
  if (steps.length) goTo(score.nearestStep(steps, event.clientX, event.clientY));
});

const staffOf = { both: () => null, right: () => score.staves[0], left: () => score.staves[1] };

function restart() {
  for (const button of document.querySelectorAll("[data-hand]")) button.setAttribute("aria-pressed", button.dataset.hand === hand);
  steps = score.steps(staffOf[hand]());
  if (view === "game") prepareGame();
  follower = new Follower(steps);
  follower.anyOctave = anyOctave;
  falling.setSong(steps, score.measures, describeKey);
  goTo(0);
}

// Starts again from a step, forgetting the results from there on.
function goTo(index) {
  stopDemo();
  results = results.slice(0, index);
  if (index === 0) results = [];
  mistakes = 0;
  guidedUntil = 0;
  follower.goTo(index);
  clearTimeout(missingTimer);
  score.clearColors();
  clearTimeout(cardTimer);
  $("card").hidden = true;
  game.place(index, results);
  results.forEach((result, i) => result && score.color(steps[i], COLORS[result]));
  showPosition();
  if (view === "game" && !level) setStatus("Elige un nivel.");
  else if (view === "game") setStatus(listening ? GAME_HELP[gameName] : "Pulsa Empezar para jugar.");
  else if (listening) setStatus("Toca las notas marcadas.");
  else setStatus("Pulsa Empezar y ponte a tocar. Para saltar a otro punto, pulsa una nota.");
  if (!level || !listening || follower.finished) return;
  if (gameName === "boss") playDemo();
  else hearPlayer();
}

function setResult(index, result) {
  results[index] = result;
  score.color(steps[index], COLORS[result]);
  if (level) game.complete(index, result);
}

function skip() {
  if (follower.finished) return;
  stopDemo();
  setResult(follower.index, "skipped");
  follower.goTo(follower.index + 1);
  clearTimeout(missingTimer);
  mistakes = 0;
  setStatus("Saltada.");
  advance();
}

function onAttack(attack) {
  if (demoing) return;
  const result = follower.handle(attack);
  if (result) report(result);
}

function onKeys(midis) {
  $("last-key").textContent = `Última tecla recibida: ${midis.map(midiName).join(", ")}.`;
  if (!listening) return;
  if (listening === "microphone") {
    if (!useMidi) return;
    listenToMidi(); // the keyboard was behind a port that looked virtual
  }
  if (demoing) return;
  const time = performance.now() / 1000;
  const result = follower.press(midis, time);
  if (!result) return;
  clearTimeout(missingTimer);
  if (result.wrong.length) lastWrong = time;
  if (result.done || result.wrong.length) report(result);
  else if (level && followPlayer(result)) return;
  else if (time - lastWrong > WRONG_SHOWN_S) missingTimer = setTimeout(report, TOGETHER_S * 1000, result);
}

// Shows what the follower said about the last notes.
function report(result) {
  const step = steps[result.index];
  if (level && followPlayer(result)) return;
  if (result.done) {
    mistakes = 0;
    setResult(result.index, result.clean ? "clean" : "corrected");
    setStatus("✓ Bien", "good");
    advance();
    return;
  }
  if (level && result.wrong.length) {
    mistakes++;
    if (mistakes >= (follower.mayBeStarting ? MANY_MISTAKES : LOST_MISTAKES)) {
      help();
      return;
    }
    game.mistake();
    showHint();
    setStatus(`Casi. Ahora toca ${step.notes.map((note) => describeKey(note).label).join(" y ")}.`, "bad");
    return;
  }
  const parts = [];
  if (result.wrong.length) parts.push(`Sobra ${result.wrong.map(midiName).join(", ")}.`);
  if (result.missing.length) parts.push(`Falta ${step.notes.filter((n) => result.missing.includes(n.midi)).map(noteLabel).join(" y ")}.`);
  setStatus(`✗ ${parts.join(" ")}`, "bad");
}

const isRightHand = (note) => note.staff === score.staves[0];

function noteLabel(note) {
  if (score.staves.length !== 2 || hand !== "both") return note.name;
  return `${note.name} (${isRightHand(note) ? "derecha" : "izquierda"})`;
}

const describeKey = (note) => ({ hand: isRightHand(note) ? "right" : "left", label: note.name.replace(/-?\d+$/, "") });

function markKeys(step) {
  keyboard.mark((step?.notes ?? []).map((note) => ({ midi: note.midi, ...describeKey(note) })));
}

function advance() {
  showPosition();
  if (level && gameName === "boss") continueDuel();
  else if (level && listening && !follower.finished) hearPlayer();
  if (!follower.finished) return;
  if (level) finishLevel();
  else setStatus("Fin.", "good");
}

function showPosition() {
  $("skip").disabled = !listening || follower.finished;
  hinted = false;
  // Only the jumps show the keys from the beginning.
  markKeys(level && gameName !== "platforms" ? null : steps[follower.index]);
  if (follower.index < guidedUntil) showHint();
  falling.show(follower.index);
  const mark = score.highlight(steps[follower.index]);
  if (!mark) return;
  // Keep the current line in view, scrolling only when it changes or is hidden.
  const view = $("scroll").getBoundingClientRect();
  const box = mark.getBoundingClientRect();
  if (box.top < view.top || box.bottom > view.bottom) {
    $("scroll").scrollBy({ top: box.top - view.top - Math.max(20, (view.height - box.height) / 4), behavior: "smooth" });
  }
}

function setStatus(text, className = "") {
  $("status").textContent = text;
  $("status").className = className;
}

// --- Game ---

// Keeps only the steps of the level, or none on the map.
function prepareGame() {
  bars = barStarts(score.measures);
  levels = splitLevels(steps, bars);
  steps = level ? steps.slice(level.from, level.to) : [];
  game = games[gameName];
  if (level) {
    game.setLevel(steps, sheetOfLevel(), levels.findIndex(({ id }) => id === level.id));
    game.bars = splitBars(steps, bars);
    games.boss.phrases = splitPhrases(steps, bars);
  }
  game.character = chosenCharacter();
  for (const each of Object.values(games)) each.running = Boolean(level) && each === game;
  $("map").hidden = Boolean(level);
  $("to-map").hidden = !level;
  if (!level) drawMap();
}

// The score of the level: whole bars, with their rests and tied notes.
function sheetOfLevel() {
  const first = bars.findLastIndex((start) => start <= steps[0].start);
  const last = bars.findLastIndex((start) => start <= steps.at(-1).start);
  const end = bars[last + 1] ?? Infinity;
  const staff = staffOf[hand]();
  const extras = score.extras.filter((extra) => extra.start >= bars[first] && extra.start < end && (staff === null || extra.staff === staff));
  const withHand = (note) => ({ ...note, hand: isRightHand(note) ? "right" : "left" });
  const sheetBars = bars.slice(first, last + 1).map((start, i) => ({
    measures: score.measures.filter((measure) => measure.start >= start && measure.start < (bars[first + i + 1] ?? Infinity)),
  }));
  return new Sheet(steps.map((step) => ({ ...step, notes: step.notes.map(withHand) })), extras.map(withHand), sheetBars, end);
}

function chosenCharacter() {
  const available = unlocked(stars.total);
  return available.find(({ id }) => id === remembered("character")) ?? available[0];
}

function drawMap() {
  for (const button of document.querySelectorAll("[data-game]")) button.setAttribute("aria-pressed", button.dataset.game === gameName);
  $("game-help").textContent = GAME_HELP[gameName];
  const shown = levels.map(({ id, name, whole }) => ({ name, whole, stars: stars.get(score.title, hand, gameName, id) }));
  showMap({ levels: shown, total: stars.total, chosen: chosenCharacter().id }, playLevel, (character) => {
    remember("character", character.id);
    drawMap();
  });
}

// Called from a tap, so that the microphone and the sound can start with it.
function playLevel(index) {
  synth.unlock();
  level = levels[index];
  restart();
  if (!listening && !$("start").disabled) start();
}

function openMap() {
  level = null;
  restart();
}

const WON = { platforms: "¡Has llegado a la meta!", castle: "¡Has salvado el castillo!", boss: "¡Has vencido al jefe!" };

function finishLevel() {
  stopDemo();
  const won = starsFor(results);
  const before = unlocked(stars.total);
  stars.save(won, score.title, hand, gameName, level.id);
  const newCharacter = unlocked(stars.total).find((character) => !before.includes(character));
  setStatus(WON[gameName], "good");
  // The last jump or throw ends before the celebration starts.
  cardTimer = setTimeout(() => {
    game.win();
    cardTimer = setTimeout(() => showCard({ stars: won, newCharacter, last: level.id === levels.at(-1).id }), CARD_DELAY_MS);
  }, 450);
}

// The games never start in the middle of a bar, nor the boss in the middle of its phrase.
function resumePoint() {
  if (follower.finished) return follower.index;
  if (gameName === "boss") return game.phraseAt(follower.index).from;
  return barAt(follower.index).from;
}

const barAt = (index) => game.bars.find(({ from, to }) => index >= from && index < to);

// --- When the player gets lost ---

// If the last keys are those of another place nearby, the game goes there: the player may have
// started the level or the bar again, or gone on after a wrong key. Returns whether it has moved.
function followPlayer({ index, wrong }) {
  if (follower.findStart()) {
    goOnFrom(follower.index);
    return true;
  }
  if (!wrong.length) return false;
  const bar = game.bars.indexOf(barAt(index));
  const { from, to } =
    gameName === "boss" ? game.phraseAt(index) : { from: game.bars[Math.max(0, bar - 1)].from, to: (game.bars[bar + 1] ?? game.bars[bar]).to };
  if (!follower.findPlayer(from, to)) return false;
  const place = follower.index;
  if (place > index) {
    results[index] = "corrected";
    for (let i = index + 1; i < place; i++) results[i] = "clean"; // played while the game was behind
  }
  goOnFrom(place);
  return true;
}

function goOnFrom(place) {
  moveGame(place);
  setStatus("✓ Seguimos desde aquí", "good");
  advance();
}

// Shows the game at another step, with the results before it.
function moveGame(place) {
  mistakes = 0;
  results = results.slice(0, place);
  score.clearColors();
  results.forEach((result, i) => result && score.color(steps[i], COLORS[result]));
  game.moveTo(place, results);
}

// Goes back to the start of the bar, plays it as an example and then shows its keys.
function help() {
  const place = resumePoint();
  follower.goTo(place);
  moveGame(place);
  guidedUntil = demoEnd();
  showPosition();
  playDemo("No pasa nada. Escucha el compás otra vez.");
}

const demoEnd = () => (gameName === "boss" ? game.phraseAt(follower.index) : barAt(follower.index)).to;

// Shows the keys of the current step. It no longer counts as played right the first time.
function showHint() {
  if (gameName === "platforms" || hinted || follower.finished) return;
  hinted = true;
  follower.clean = false;
  markKeys(steps[follower.index]);
}

games.castle.onArrival = showHint;

// --- The duel ---

// After a step: the next one, or another phrase if the boss has just been hit.
function continueDuel() {
  if (!listening || follower.finished) return;
  if (game.phraseAt(follower.index).from === follower.index) {
    demoing = true;
    demoTimer = setTimeout(() => playDemo(), BOSS_PAUSE_MS);
  } else {
    hearPlayer();
  }
}

// Plays the bar that starts at the current step, or the phrase of the boss, on the drawn piano too.
function playDemo(message = "Escucha y mira las teclas.") {
  stopDemo();
  demoing = true;
  game.turn = "boss";
  $("listen-again").hidden = true;
  setStatus(message);
  const to = demoEnd();
  const playStep = (index) => {
    if (index === to) {
      game.playing = null;
      demoTimer = setTimeout(startPlayerTurn, listening === "microphone" ? ECHO_MS : 0);
      return;
    }
    const step = steps[index];
    const beats = index + 1 < to ? steps[index + 1].start - step.start : Math.max(...step.notes.map((note) => note.beats));
    const seconds = Math.min(DEMO_MAX_NOTE_S, Math.max(0.25, beats * DEMO_BEAT_S));
    game.playing = index;
    markKeys(step);
    synth.play(step.midis, seconds * 0.85);
    demoTimer = setTimeout(() => {
      markKeys(null); // a gap, so that a repeated key is seen twice
      demoTimer = setTimeout(playStep, seconds * 150, index + 1);
    }, seconds * 850);
  };
  // First a moment to stop playing and look.
  demoTimer = setTimeout(playStep, DEMO_DELAY_MS, follower.index);
}

function hearPlayer() {
  demoing = false;
  game.turn = "player";
  $("listen-again").hidden = false;
  clearTimeout(hintTimer);
  if (gameName === "boss") hintTimer = setTimeout(showHint, BOSS_HINT_MS);
}

function startPlayerTurn() {
  hearPlayer();
  // The jumps always show the keys.
  if (hinted || gameName === "platforms") markKeys(steps[follower.index]);
  setStatus("¡Te toca! Repítelo.");
}

function stopDemo() {
  clearTimeout(demoTimer);
  clearTimeout(hintTimer);
  demoing = false;
  game.playing = null;
  $("listen-again").hidden = true;
}

$("listen-again").addEventListener("click", () => {
  synth.unlock();
  goTo(resumePoint());
  if (gameName !== "boss") playDemo(); // goTo has already started the boss
});

for (const button of document.querySelectorAll("[data-game]")) {
  button.addEventListener("click", () => {
    gameName = button.dataset.game;
    remember("game", gameName);
    openMap();
  });
}

$("to-map").addEventListener("click", openMap);
$("card-map").addEventListener("click", openMap);
$("again").addEventListener("click", restart);
$("next-level").addEventListener("click", () => playLevel(levels.findIndex(({ id }) => id === level.id) + 1));

// --- Microphone and MIDI ---

$("start").addEventListener("click", () => {
  if (listening) {
    stop("Parado.");
    return;
  }
  synth.unlock();
  start();
});

const microphoneSupported = Boolean(navigator.mediaDevices?.getUserMedia && window.AudioContext); // false without HTTPS
$("start").disabled = !microphoneSupported && !midiSupported();

async function start() {
  $("start").disabled = true;
  // Safari only starts an AudioContext created inside the tap handler, before any await.
  const context = microphoneSupported ? new AudioContext() : null;
  context?.resume();
  if (useMidi) await openMidi();
  if (useMidi && midi?.keyboard) {
    context?.close();
    begin("midi");
    return;
  }
  if (!context) {
    $("start").disabled = false;
    setStatus("No se ha encontrado ningún teclado MIDI, y este navegador no permite usar el micrófono.", "bad");
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    await context.resume();
  } catch (error) {
    context.close();
    $("start").disabled = false;
    setStatus(microphoneError(error), "bad");
    return;
  }
  const analyser = context.createAnalyser();
  analyser.fftSize = HISTORY_SIZE;
  // Muted output: makes sure the browser runs the analyser without playing the piano on the speaker.
  const mute = context.createGain();
  mute.gain.value = 0;
  context.createMediaStreamSource(stream).connect(analyser).connect(mute).connect(context.destination);
  const listener = new ChordListener(context.sampleRate);
  listener.minLevel = minLevel;
  audio = { context, stream, analyser, listener, samples: new Float32Array(HISTORY_SIZE) };

  const interrupted = () => context === audio?.context && stop("El micrófono se ha interrumpido. Pulsa Empezar para continuar.", "bad");
  context.addEventListener("statechange", () => context.state !== "running" && interrupted());
  stream.getAudioTracks()[0].addEventListener("ended", interrupted);
  showAudioInfo();
  begin("microphone");
  requestAnimationFrame(update);
}

function begin(source) {
  navigator.wakeLock?.request("screen").catch(() => {}); // keep the screen on while playing
  setListening(source);
  $("start").textContent = "Parar";
  $("start").disabled = false;
  if (steps.length && follower.finished) restart();
  else goTo(level ? resumePoint() : follower.index);
}

function setListening(source) {
  listening = source;
  for (const each of Object.values(games)) each.active = Boolean(source);
  $("source").hidden = source !== "midi";
  $("meter").hidden = source === "midi";
  showMidiInfo();
}

// Asks for MIDI only once. Without permission the microphone is still there.
async function openMidi() {
  if (midi || !midiSupported()) return;
  try {
    midi = await MidiInput.open(onKeys, onMidiChange);
  } catch (error) {
    console.error(error);
  }
}

function onMidiChange() {
  showMidiInfo();
  if (listening === "microphone" && useMidi && midi.keyboard) listenToMidi();
  else if (listening === "midi" && !midi.keyboard) stop("El teclado MIDI se ha desconectado. Conéctalo y pulsa Empezar.", "bad");
}

// Changes from the microphone to MIDI without losing the place in the score.
function listenToMidi() {
  closeMicrophone();
  setListening("midi");
}

function showMidiInfo() {
  $("source").textContent = `MIDI: ${midi?.keyboard ?? "teclado"}`;
  if (!midiSupported()) $("midi-info").textContent = "MIDI: este navegador no lo admite.";
  else if (!midi) $("midi-info").textContent = "MIDI: se buscará un teclado al pulsar Empezar.";
  else $("midi-info").textContent = midi.keyboard ? `MIDI: conectado a ${midi.keyboard}.` : "MIDI: no hay ningún teclado conectado.";
}
showMidiInfo();

function closeMicrophone() {
  if (!audio) return;
  const { context, stream } = audio;
  audio = null;
  stream.getTracks().forEach((track) => track.stop());
  context.close();
  $("meter-fill").style.width = "0";
  $("audio-info").textContent = "El micrófono está apagado.";
}

function stop(message, className) {
  closeMicrophone();
  clearTimeout(missingTimer);
  stopDemo();
  setListening(null);
  $("start").textContent = "Empezar";
  $("skip").disabled = true;
  if (message) setStatus(message, className);
}

function update() {
  if (!audio) return;
  const { context, analyser, listener, samples } = audio;
  const end = Math.round(context.currentTime * context.sampleRate);
  analyser.getFloatTimeDomainData(samples);
  listener.feed(samples, end, () => follower.expected(), onAttack);
  $("meter-fill").style.width = `${meterPosition(levelDb(samples))}%`;
  requestAnimationFrame(update);
}

function levelDb(samples) {
  let sum = 0;
  for (let i = samples.length - LEVEL_SAMPLES; i < samples.length; i++) sum += samples[i] ** 2;
  return 10 * Math.log10(sum / LEVEL_SAMPLES + 1e-10);
}

const meterPosition = (level) => Math.min(100, Math.max(0, level + 100));

function microphoneError(error) {
  switch (error.name) {
    case "NotAllowedError":
      return "No hay permiso para usar el micrófono. En Safari, abre el menú de la página en la barra de direcciones, entra en los ajustes del sitio web, permite el micrófono y recarga la página.";
    case "NotFoundError":
      return "No se ha encontrado ningún micrófono en este dispositivo.";
    case "NotReadableError":
      return "Otra aplicación está usando el micrófono. Ciérrala y vuelve a pulsar Empezar.";
    default:
      return `No se ha podido abrir el micrófono (${error.name}: ${error.message}).`;
  }
}

// Shows whether the device really applied the requested settings.
function showAudioInfo() {
  const settings = audio.stream.getAudioTracks()[0].getSettings();
  const state = (value) => (value === undefined ? "sin datos" : value ? "activado" : "desactivado");
  $("audio-info").textContent =
    `${audio.context.sampleRate} Hz · Cancelación de eco: ${state(settings.echoCancellation)}` +
    ` · Reducción de ruido: ${state(settings.noiseSuppression)}` +
    ` · Ganancia automática: ${state(settings.autoGainControl)}`;
}

$("any-octave").addEventListener("change", () => {
  anyOctave = $("any-octave").checked;
  follower.anyOctave = anyOctave;
});

$("use-midi").addEventListener("change", () => {
  useMidi = $("use-midi").checked;
  if (listening) stop("Pulsa Empezar para continuar.");
});

$("show-keyboard").addEventListener("change", updateKeyboard);

$("min-level").value = minLevel;
$("min-level").addEventListener("input", updateMinLevel);
function updateMinLevel() {
  minLevel = Number($("min-level").value);
  if (audio) audio.listener.minLevel = minLevel;
  $("min-level-value").textContent = `${minLevel} dB`;
  $("meter-mark").style.left = `${meterPosition(minLevel)}%`;
}
updateMinLevel();

// --- Startup ---

async function openLinkOrLastSong() {
  const linked = await songFromLink();
  if (linked) {
    history.replaceState(null, "", location.pathname + location.search);
    await addSong(linked);
  } else {
    await openSong(remembered("last-song"));
  }
  if (!window.isSecureContext) {
    setStatus("Esta página no usa HTTPS y el navegador no permite usar el micrófono ni el MIDI. ", "bad");
    const link = document.createElement("a");
    link.href = location.href.replace(/^http:/, "https:");
    link.textContent = "Abrir la versión segura (HTTPS)";
    $("status").append(link);
  } else if ($("start").disabled) {
    setStatus("Este navegador no permite usar el micrófono desde una página web. Actualiza Safari o iPadOS.", "bad");
  }
}

setView(view);
window.addEventListener("hashchange", openLinkOrLastSong);
openLinkOrLastSong();
