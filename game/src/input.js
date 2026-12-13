// Keyboard and mouse input: held directions, one-shot action keys and
// click-to-swim on the maze.

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas, handlers) {
  const held = [];
  let dashHeld = false;

  function onKeyDown(event) {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.some(([x, y]) => x === dir[0] && y === dir[1])) held.push(dir);
      handlers.onAnyKey();
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') dashHeld = true;
    if (event.repeat) return;
    handlers.onAnyKey();
    if (event.code === 'Space') { event.preventDefault(); handlers.onSonar(); }
    else if (event.code === 'Enter') handlers.onConfirm();
    else if (event.code === 'KeyP') handlers.onPause();
    else if (event.code === 'KeyH') handlers.onHelp();
    else if (event.code === 'KeyM') handlers.onMute();
    else if (event.code === 'KeyR') handlers.onRestart();
    else if (event.code === 'KeyV') handlers.onCamToggle();
    else if (event.code === 'KeyT') handlers.onTimeTrial();
    else if (event.code === 'KeyY') handlers.onDaily();
  }

  function onKeyUp(event) {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      const index = held.findIndex(([x, y]) => x === dir[0] && y === dir[1]);
      if (index >= 0) held.splice(index, 1);
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') dashHeld = false;
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    handlers.onClick((event.clientX - rect.left) * scaleX,
      (event.clientY - rect.top) * scaleY);
  }

  globalThis.addEventListener('keydown', onKeyDown);
  globalThis.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);

  return {
    intent() {
      return { dir: held.length ? held[held.length - 1] : null, dash: dashHeld };
    },
  };
}
