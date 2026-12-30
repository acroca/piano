// Makes the buttons easier to press on a touch screen. Browsers forget a press when the finger
// slides a little, which is what happens when reaching for the screen from the piano.
const MARGIN_PX = 24; // how far outside the button the finger may be lifted
const SCROLLED_PX = 8; // if the button itself has moved more than this, the player was scrolling
const REPEATED_MS = 500; // a click of the browser this soon after ours is the same press

export function easyPresses(root = document) {
  let press = null; // { id, button, top }
  let clicked = null; // { button, time } of the last click made here

  root.addEventListener("touchstart", (event) => {
    const button = event.target.closest?.("button:enabled");
    const id = event.changedTouches[0].identifier;
    press = button && event.touches.length === 1 ? { id, button, top: button.getBoundingClientRect().top } : null;
  }, { passive: true });

  // The browser cancels the pointer when it starts to scroll.
  for (const type of ["touchcancel", "pointercancel"]) root.addEventListener(type, () => (press = null));

  root.addEventListener("touchend", (event) => {
    const touch = press && [...event.changedTouches].find(({ identifier }) => identifier === press.id);
    if (!touch) return;
    const { button, top } = press;
    press = null;
    const box = button.getBoundingClientRect();
    const scrolled = Math.abs(box.top - top) > SCROLLED_PX;
    const near =
      touch.clientX > box.left - MARGIN_PX && touch.clientX < box.right + MARGIN_PX &&
      touch.clientY > box.top - MARGIN_PX && touch.clientY < box.bottom + MARGIN_PX;
    if (scrolled || !near) return;
    if (event.cancelable) event.preventDefault(); // the browser would click again
    clicked = { button, time: performance.now() };
    button.click();
  }, { passive: false });

  // After a slide the event above can't always be prevented.
  root.addEventListener("click", (event) => {
    if (!event.isTrusted || !clicked?.button.contains(event.target)) return;
    if (performance.now() - clicked.time < REPEATED_MS) event.stopImmediatePropagation();
  }, { capture: true });
}
