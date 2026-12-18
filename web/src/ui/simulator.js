// Embeddable simulator: palate pads + mode switcher + gesture log + chess trainer.
// Used on the landing page and in the companion app.

import { Rig, CHORD, bindKeyboard, bindPointerPads } from '../core/rig.js';
import { MODES } from '../core/gestures.js';
import { palateSVG, renderPalate } from './palate.js';
import { createChess } from '../demos/chess.js';

const LABEL = {
  press: 'flat press',
  tap: 'tap (ignored on its own)',
  double: 'double tap',
  hold: 'hold',
  long: 'long press',
};

export function describe(e) {
  switch (e.type) {
    case 'gesture':
      return LABEL[e.name] ?? e.name;
    case 'mode':
      return `mode → ${e.mode}`;
    case 'key':
      return `key ${e.key === ' ' ? 'Space' : e.key}`;
    case 'click':
      return `${e.button} click`;
    case 'move':
      return null;
    default:
      return null;
  }
}

export function createSimulator(root, { mode = 'chess' } = {}) {
  root.classList.add('sim');
  root.tabIndex = -1;
  root.innerHTML = `
    <div class="sim-controls">
      <div class="sim-palate" tabindex="0" aria-label="Simulator. Focus here and use the arrow keys; Space is a flat press.">
        ${palateSVG()}
      </div>
      <button type="button" class="sim-flat" data-bits="${CHORD}">Flat press <span>Space</span></button>
      <div class="sim-modes" role="radiogroup" aria-label="Mode">
        ${MODES.map((m) => `<button type="button" role="radio" data-mode="${m}">${m}</button>`).join('')}
      </div>
      <ol class="sim-log" aria-live="polite" aria-label="Gesture log"></ol>
    </div>
    <div class="sim-stage">
      <div class="sim-chess"></div>
      <div class="sim-pointer" aria-hidden="true"></div>
      <p class="sim-stage-note"></p>
    </div>`;

  const rig = new Rig({ mode });
  const svg = root.querySelector('.palate');
  const log = root.querySelector('.sim-log');
  const stage = root.querySelector('.sim-stage');
  const pointer = root.querySelector('.sim-pointer');
  const note = root.querySelector('.sim-stage-note');
  const modeButtons = root.querySelectorAll('[data-mode]');
  const chess = createChess(root.querySelector('.sim-chess'));
  let px = 0.5;
  let py = 0.5;

  function setModeUI(m) {
    modeButtons.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === m)));
    root.dataset.mode = m;
    note.textContent =
      m === 'mouse'
        ? 'Mouse mode: pads glide the pointer, hold clicks, double tap right-clicks.'
        : m === 'arrows'
          ? 'Arrow mode: pads repeat arrow keys while held. Hold = Space, double tap = Enter.'
          : 'Chess mode: one square per press. Hold = Enter, double tap = Escape.';
  }

  function addLog(text) {
    const li = document.createElement('li');
    li.textContent = text;
    log.prepend(li);
    while (log.children.length > 6) log.lastChild.remove();
  }

  rig.addEventListener('frame', (ev) => renderPalate(svg, ev.detail));
  rig.addEventListener('gesture', (ev) => {
    const e = ev.detail;
    const text = describe(e);
    if (text) addLog(text);
    if (e.type === 'mode') setModeUI(e.mode);
    if (e.type === 'key') chess.handle(e);
    if (e.type === 'move') {
      const r = stage.getBoundingClientRect();
      px = Math.min(1, Math.max(0, px + e.dx / r.width));
      py = Math.min(1, Math.max(0, py + e.dy / r.height));
      pointer.style.transform = `translate(${px * r.width}px, ${py * r.height}px)`;
    }
    if (e.type === 'click') {
      pointer.classList.remove('click', 'right');
      void pointer.offsetWidth;
      pointer.classList.add('click');
      if (e.button === 'right') pointer.classList.add('right');
    }
  });

  modeButtons.forEach((b) =>
    b.addEventListener('click', () => {
      rig.engine.setMode(b.dataset.mode);
      setModeUI(b.dataset.mode);
    }),
  );

  bindKeyboard(root, rig);
  bindPointerPads(root.querySelector('.sim-controls'), rig);
  setModeUI(mode);
  requestAnimationFrame(() => {
    const r = stage.getBoundingClientRect();
    pointer.style.transform = `translate(${px * r.width}px, ${py * r.height}px)`;
  });
  rig.start();
  return { rig, chess };
}
