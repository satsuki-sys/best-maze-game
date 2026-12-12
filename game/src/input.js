// Input for Lanterndeep: keyboard walking, click-to-pathfind with the
// mouse, swipe and pad touches, and every button on the panel/overlays.

import { VIEW } from './config.js';
import { buttonsFor, screenToCell } from './render.js';

const KEY_TO_DIR = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
};

export function attachInput(canvas, game) {
  const held = new Set();
  let swipeStart = null;

  const toCanvasPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  };

  const buttonAt = (point) => buttonsFor(game.run).find(
    (b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h,
  ) ?? null;

  window.addEventListener('keydown', (event) => {
    const dir = KEY_TO_DIR[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.has(dir)) {
        held.add(dir);
        game.pressDirection(dir);
      }
      return;
    }
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === 'n') game.newMaze();
    else if (key === 'r') game.restartMaze();
    else if (key === 'h') game.useHint();
    else if (key === 'p' || key === 'escape') game.togglePauseOrHelp();
    else if (key === 'm') game.toggleSound();
    else if (key === '?') game.toggleHelp();
    else if (key === 'enter' || key === ' ') {
      event.preventDefault();
      game.confirm();
    } else if (key === '1') game.chooseDifficulty('novice');
    else if (key === '2') game.chooseDifficulty('keeper');
    else if (key === '3') game.chooseDifficulty('deep');
  });

  window.addEventListener('keyup', (event) => {
    const dir = KEY_TO_DIR[event.code];
    if (dir) {
      held.delete(dir);
      game.releaseDirection(dir, [...held]);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const button = buttonAt(toCanvasPoint(event));
    game.hoveredId = button ? button.id : null;
    canvas.style.cursor = button ? 'pointer' : 'crosshair';
  });

  canvas.addEventListener('pointerdown', (event) => {
    game.audio.wake();
    const point = toCanvasPoint(event);
    const button = buttonAt(point);
    if (button) {
      game.pressButton(button.id);
      return;
    }
    swipeStart = { ...point, at: performance.now() };
    if (
      point.x >= VIEW.mazeX && point.x <= VIEW.mazeX + VIEW.mazeW
      && point.y >= VIEW.mazeY && point.y <= VIEW.mazeY + VIEW.mazeH
      && game.camera
    ) {
      const cell = screenToCell(game.run, game.camera, point.x, point.y);
      game.clickCell(cell.x, cell.y);
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    if (!swipeStart) return;
    const point = toCanvasPoint(event);
    const dx = point.x - swipeStart.x;
    const dy = point.y - swipeStart.y;
    swipeStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 36) return;
    const dir = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');
    game.swipeDirection(dir);
  });

  document.querySelectorAll('#touchpad .pad').forEach((pad) => {
    const dir = pad.getAttribute('data-dir');
    pad.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      game.audio.wake();
      game.pressDirection(dir);
    });
    pad.addEventListener('pointerup', () => game.releaseDirection(dir, []));
    pad.addEventListener('pointerleave', () => game.releaseDirection(dir, []));
  });
}
