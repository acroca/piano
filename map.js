// The screens of the game around a level: the map with the levels and the characters, and the
// card at the end of a level.
import { CHARACTERS, drawCharacter } from "./characters.js?v=2";

const $ = (id) => document.getElementById(id);
const PORTRAIT_PX = 84;

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

function starRow(stars) {
  const row = element("span", "stars");
  for (let i = 0; i < 3; i++) row.append(element("span", i < stars ? "star won" : "star", "★"));
  row.role = "img";
  row.ariaLabel = `${stars} de 3 estrellas`;
  return row;
}

function portrait(character, locked) {
  const canvas = element("canvas", locked ? "portrait locked" : "portrait");
  canvas.width = canvas.height = PORTRAIT_PX * 2;
  const context = canvas.getContext("2d");
  context.translate(PORTRAIT_PX, PORTRAIT_PX * 2 - 12);
  context.scale(1.45, 1.45);
  drawCharacter(context, character, { t: 1 });
  return canvas;
}

// The stars that unlock a character. base: where the goals of the newer ones are counted from.
const goalOf = ({ stars, extra }, base) => stars ?? base + extra;

export const unlocked = (total, base) => CHARACTERS.filter((character) => goalOf(character, base) <= total);

// levels: [{ name, whole, stars, record }]. chosen: the id of the character in use.
export function showMap({ levels, total, base, chosen }, onLevel, onCharacter) {
  $("total").textContent = `★ ${total}`;
  $("total").ariaLabel = `${total} estrellas`;
  const next = levels.findIndex(({ stars }) => !stars); // the first level without stars
  $("levels").replaceChildren(
    ...levels.map(({ name, whole, stars, record }, i) => {
      const badge = element("span", "badge", whole ? "♛" : String(i + 1));
      const button = element("button", i === next ? "level next" : "level", badge, element("span", "", name), starRow(stars));
      if (record) button.append(element("span", "record", `Récord: ${record}`));
      button.addEventListener("click", () => onLevel(i));
      return button;
    }),
  );
  $("characters").replaceChildren(
    ...CHARACTERS.map((character) => {
      const goal = goalOf(character, base);
      const locked = goal > total;
      const button = element("button", "character", portrait(character, locked), element("span", "", locked ? `★ ${goal}` : character.name));
      button.disabled = locked;
      if (locked) button.ariaLabel = `Se desbloquea con ${goal} estrellas`;
      button.setAttribute("aria-pressed", character.id === chosen);
      button.addEventListener("click", () => onCharacter(character));
      return button;
    }),
  );
}

// newCharacter: the one that these stars have just unlocked, if any.
// text: what to say instead of how to win more stars.
export function showCard({ stars, newCharacter, last, text }) {
  $("card-title").textContent = ["¡Casi!", "¡Conseguido!", "¡Muy bien!", "¡Fantástico!"][stars];
  $("card-stars").replaceChildren(starRow(stars));
  $("card-text").textContent = text ?? [
    "Toca más notas sin saltarlas para ganar estrellas.",
    "Acierta más notas a la primera para ganar otra estrella.",
    "Te falta muy poco para las tres estrellas.",
    "Has ganado las tres estrellas.",
  ][stars];
  $("card-new").hidden = !newCharacter;
  if (newCharacter) $("card-new").replaceChildren(portrait(newCharacter, false), element("strong", "", `¡Nuevo personaje: ${newCharacter.name}!`));
  $("next-level").hidden = last || !stars;
  $("card").hidden = false;
}
