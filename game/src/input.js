// Keyboard and mouse: arrows/WASD-adjacent stick, Shift/Ctrl throttle lever,
// Space air-brake, and drag-to-steer with the mouse. Clicks are reported
// separately so screens can offer buttons without fighting the stick.

import { clamp } from './random.js';

export function createInput(canvas, onAction) {
  const keys = new Set();
  const mouse = { x: -999, y: -999, down: false, startX: 0, startY: 0, moved: 0 };
  let click = null;

  const HANDLED = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
  ]);

  window.addEventListener('keydown', (e) => {
    if (HANDLED.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyP' || e.code === 'Escape') onAction('pause');
    else if (e.code === 'KeyH') onAction('help');
    else if (e.code === 'KeyM') onAction('mute');
    else if (e.code === 'KeyR') onAction('restart');
    else if (e.code === 'Enter') onAction('confirm');
    else if (e.code === 'Digit1') onAction('mission-0');
    else if (e.code === 'Digit2') onAction('mission-1');
    else if (e.code === 'Digit3') onAction('mission-2');
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (mouse.down) mouse.moved = Math.max(mouse.moved, Math.hypot(e.clientX - mouse.startX, e.clientY - mouse.startY));
  });
  canvas.addEventListener('pointerdown', (e) => {
    mouse.down = true; mouse.moved = 0;
    mouse.x = mouse.startX = e.clientX;
    mouse.y = mouse.startY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', (e) => {
    mouse.down = false;
    if (mouse.moved < 7) click = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointercancel', () => { mouse.down = false; });

  return {
    mouse,
    consumeClick() {
      const c = click;
      click = null;
      return c;
    },
    poll() {
      let pitch = 0, roll = 0, throttle = 0;
      if (keys.has('ArrowUp')) pitch += 1;
      if (keys.has('ArrowDown')) pitch -= 1;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyW')) throttle += 1;
      if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyS')) throttle -= 1;
      if (mouse.down && mouse.moved >= 7) {
        roll += clamp((mouse.x - mouse.startX) / 150, -1, 1);
        pitch += clamp(-(mouse.y - mouse.startY) / 150, -1, 1);
      }
      return {
        pitch: clamp(pitch, -1, 1),
        roll: clamp(roll, -1, 1),
        throttle,
        brake: keys.has('Space'),
      };
    },
  };
}
