import { NoteDetector, noteName, BUFFER_SIZE } from "./detector.js";

const WHITE_KEYS = [60, 62, 64, 65, 67, 69, 71, 72]; // C4 to C5
const TEST_LENGTH = 20;
const HISTORY_LENGTH = 12;

const $ = (id) => document.getElementById(id);
const detector = new NoteDetector();

let audio = null; // { context, stream, analyser, samples }
let mode = "free";
let history = [];
let test = null; // { targets, index, attempts, failures }

// --- Microphone ---

$("start-button").addEventListener("click", start);

if (!window.isSecureContext) {
  stop("Esta página no usa HTTPS y el navegador no permite usar el micrófono. ");
  const link = document.createElement("a");
  link.href = location.href.replace(/^http:/, "https:");
  link.textContent = "Abrir la versión segura (HTTPS)";
  $("message").append(link);
  $("start-button").hidden = true;
} else if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
  stop("Este navegador no permite usar el micrófono desde una página web. Actualiza Safari o iPadOS.");
  $("start-button").hidden = true;
}

async function start() {
  $("start-button").disabled = true;
  $("message").hidden = true;
  // Safari only starts an AudioContext created inside the tap handler, before any await.
  const context = new AudioContext();
  context.resume();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    await context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = BUFFER_SIZE;
    // Muted output: makes sure the browser runs the analyser without playing the piano on the speaker.
    const mute = context.createGain();
    mute.gain.value = 0;
    context.createMediaStreamSource(stream).connect(analyser).connect(mute).connect(context.destination);
    audio = { context, stream, analyser, samples: new Float32Array(BUFFER_SIZE) };
  } catch (error) {
    context.close();
    stop(microphoneError(error));
    return;
  }

  const interrupted = () => stop("El micrófono se ha interrumpido. Pulsa Empezar para continuar.");
  context.addEventListener("statechange", () => {
    if (context === audio?.context && context.state !== "running") interrupted();
  });
  audio.stream.getAudioTracks()[0].addEventListener("ended", interrupted);
  navigator.wakeLock?.request("screen").catch(() => {}); // keep the screen on while playing

  showAudioInfo();
  $("start").hidden = true;
  $("app").hidden = false;
  requestAnimationFrame(update);
}

function stop(message) {
  if (audio) {
    const { context, stream } = audio;
    audio = null;
    stream.getTracks().forEach((track) => track.stop());
    context.close();
  }
  $("message").textContent = message;
  $("message").hidden = false;
  $("start-button").disabled = false;
  $("start").hidden = false;
  $("app").hidden = true;
}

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

// --- Main loop ---

function update() {
  if (!audio) return;
  audio.analyser.getFloatTimeDomainData(audio.samples);
  const result = detector.process(audio.samples, audio.context.sampleRate, performance.now());

  $("level").textContent = `${Math.round(result.level)} dB`;
  $("meter-fill").style.width = `${meterPosition(result.level)}%`;
  if (mode === "free") showFree(result);
  else if (result.note !== null) answer(result.note);

  requestAnimationFrame(update);
}

const meterPosition = (level) => Math.min(100, Math.max(0, level + 100));

// --- Free mode ---

function showFree(result) {
  $("free").classList.toggle("idle", !result.valid);
  if (result.valid) {
    $("freq").textContent = `${result.freq.toFixed(1).replace(".", ",")} Hz`;
    const cents = Math.round(result.cents);
    $("cents").textContent = `${cents > 0 ? "+" : ""}${cents} cents`;
  }
  if (result.midi !== null) $("clarity").textContent = `${Math.round(result.clarity * 100)} %`;
  if (result.note !== null) {
    const name = noteName(result.note);
    $("note").textContent = name.es;
    $("note-en").textContent = name.en;
    history = [...history, name.es].slice(-HISTORY_LENGTH);
    $("history").textContent = history.join(" · ");
  }
}

// --- Test mode ---

$("free-tab").addEventListener("click", () => setMode("free"));
$("test-tab").addEventListener("click", () => setMode("test"));
$("skip").addEventListener("click", skip);
$("repeat").addEventListener("click", newTest);

function setMode(newMode) {
  mode = newMode;
  $("free-tab").setAttribute("aria-pressed", mode === "free");
  $("test-tab").setAttribute("aria-pressed", mode === "test");
  $("free").hidden = mode !== "free";
  if (mode === "test" && !test) newTest();
  else showTest();
}

function newTest() {
  const targets = Array.from({ length: TEST_LENGTH }, () => WHITE_KEYS[Math.floor(Math.random() * WHITE_KEYS.length)]);
  test = { targets, index: 0, attempts: [], failures: [] };
  setFeedback("", "");
  showTest();
}

function answer(midi) {
  if (test.index >= TEST_LENGTH) return;
  const target = test.targets[test.index];
  test.attempts.push(midi);
  if (midi === target) {
    setFeedback(`✓ Correcta: ${bothNames(midi)}`, "good");
    next();
  } else {
    const octave = isOctaveError(target, midi) ? " (error de octava)" : "";
    setFeedback(`✗ Detectada: ${bothNames(midi)}${octave}. Tócala otra vez.`, "bad");
  }
}

function skip() {
  setFeedback(`Saltada: ${bothNames(test.targets[test.index])}`, "");
  next();
}

// Moves on to the next note. It is a failure unless the first attempt was the target.
function next() {
  const target = test.targets[test.index];
  const first = test.attempts[0] ?? null;
  if (first !== target) test.failures.push({ number: test.index + 1, target, first });
  test.attempts = [];
  test.index++;
  showTest();
}

function showTest() {
  const finished = test !== null && test.index >= TEST_LENGTH;
  $("test").hidden = mode !== "test" || finished;
  $("results").hidden = mode !== "test" || !finished;
  if (mode !== "test") return;
  if (finished) {
    showResults();
  } else {
    const name = noteName(test.targets[test.index]);
    $("progress").textContent = `Nota ${test.index + 1} de ${TEST_LENGTH}. Toca:`;
    $("target").textContent = name.es;
    $("target-en").textContent = name.en;
  }
}

function showResults() {
  const hits = TEST_LENGTH - test.failures.length;
  const octaves = test.failures.filter((f) => isOctaveError(f.target, f.first)).length;
  $("score").textContent = `${Math.round((hits / TEST_LENGTH) * 100)} %`;
  $("score-detail").textContent = `${hits} de ${TEST_LENGTH}. Fallos: ${test.failures.length}, de octava: ${octaves}`;
  $("failures").replaceChildren(
    ...test.failures.map(({ number, target, first }) => {
      const item = document.createElement("li");
      const detected = first === null ? "saltada sin detectar nada" : `detectada ${bothNames(first)}`;
      item.textContent = `Nota ${number}: pedida ${bothNames(target)}, ${detected}`;
      if (isOctaveError(target, first)) {
        const mark = document.createElement("strong");
        mark.className = "bad";
        mark.textContent = " · ERROR DE OCTAVA";
        item.append(mark);
      }
      return item;
    }),
  );
}

function setFeedback(text, className) {
  $("feedback").textContent = text;
  $("feedback").className = `medium ${className}`;
}

function bothNames(midi) {
  const name = noteName(midi);
  return `${name.es} (${name.en})`;
}

function isOctaveError(target, detected) {
  return detected !== null && detected !== target && (detected - target) % 12 === 0;
}

// --- Thresholds ---

$("min-level").value = detector.minLevel;
$("min-clarity").value = detector.minClarity * 100;
$("min-level").addEventListener("input", updateThresholds);
$("min-clarity").addEventListener("input", updateThresholds);

function updateThresholds() {
  detector.minLevel = Number($("min-level").value);
  detector.minClarity = Number($("min-clarity").value) / 100;
  $("min-level-value").textContent = `${detector.minLevel} dB`;
  $("min-clarity-value").textContent = `${$("min-clarity").value} %`;
  $("meter-mark").style.left = `${meterPosition(detector.minLevel)}%`;
}

updateThresholds();
setMode("free");
