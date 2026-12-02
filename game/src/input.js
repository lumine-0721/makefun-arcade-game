// Keyboard and pointer input. Held keys/pointer give continuous steering and firing; one-shot
// presses (start, pause, restart) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost or counted twice.

export const ACTION_START = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const START = new Set(['Space', 'Enter', 'KeyR']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let firing = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (START.has(event.code)) {
      firing = true;
      if (!event.repeat) actions |= ACTION_START;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (START.has(event.code)) firing = false;
  });
  // A key or pointer released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    left = right = firing = false;
  });
  target.addEventListener('pointerdown', () => {
    firing = true;
    actions |= ACTION_START;
  });
  window.addEventListener('pointerup', () => {
    firing = false;
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    // Pointing downfield steers the turret; all pointer control is on the one canvas.
    steering = x < 640 ? -1 : 1;
  });
  let steering = 0;

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0) + steering;
    },
    /** True while Space or the mouse button is held. */
    firing() {
      return firing;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
