// The songs: the built-in ones plus the scores the user opened, kept in localStorage.
const KEY = "songs";
const BUILT_IN = [
  { id: "waltz", title: "Waltz", url: "scores/waltz.musicxml?v=2" },
  { id: "ode-to-joy", title: "Himno a la alegría", url: "scores/ode-to-joy.musicxml" },
  { id: "jingle-bells", title: "Dulce Navidad", url: "scores/jingle-bells.musicxml" },
];

// The waltz was first shared as a file with two wrong notes. Copies saved then are left out, so
// that they don't hide the corrected one.
const isOldWaltz = ({ title, content }) =>
  title === "Waltz" && content.includes("J. A. Metcalf") && /<step>A<\/step><octave>5<\/octave><\/pitch><duration>6</.test(content);

function savedSongs() {
  try {
    return (JSON.parse(localStorage.getItem(KEY)) ?? []).filter((song) => !isOldWaltz(song));
  } catch {
    return [];
  }
}

// Each song has either its content or a url. A saved song replaces the built-in one with its title.
export function listSongs() {
  const saved = savedSongs();
  return [...BUILT_IN.filter((song) => !saved.some((s) => s.title === song.title)), ...saved];
}

// Saves a song, replacing one with the same title. Returns its id, or null if there is no room.
export function saveSong(title, content) {
  const id = `saved:${title}`;
  try {
    localStorage.setItem(KEY, JSON.stringify([...savedSongs().filter((s) => s.id !== id), { id, title, content }]));
    localStorage.setItem("last-song", id);
    return id;
  } catch {
    return null;
  }
}

// Reads a MusicXML file as text, or a compressed .mxl file as a binary string.
export async function readSong(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return binary;
  }
  const utf16 = { 0xfeff: "utf-16be", 0xfffe: "utf-16le" }[(bytes[0] << 8) | bytes[1]];
  return new TextDecoder(utf16 ?? "utf-8").decode(bytes);
}

// A link can carry a score after "#partitura=", as base64url of gzipped MusicXML. That part of
// the address never leaves the device. Returns null if there is none or it is damaged.
export async function songFromLink() {
  const data = location.hash.match(/^#partitura=([\w-]+)/)?.[1];
  if (!data) return null;
  try {
    const bytes = Uint8Array.from(atob(data.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  } catch (error) {
    console.error(error);
    return null;
  }
}
