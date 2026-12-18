// The rig wires a sensor source (simulated or a real device) through pad processing
// and the gesture engine, ticking at 100 Hz like the firmware loop.

import { GestureEngine, PAD } from './gestures.js';
import { PadProcessor, SimSensor } from './pads.js';

export const CHORD = (1 << PAD.LEFT) | (1 << PAD.RIGHT);
const TICK_MS = 10;

export class Rig extends EventTarget {
  constructor({ mode = 'mouse', engine = {} } = {}) {
    super();
    this.sensor = new SimSensor();
    this.pads = new PadProcessor(4);
    this.engine = new GestureEngine({ mode, ...engine }, (e) => this._emit('gesture', e));
    this.source = 'sim';
    this.inputMask = 0; // what the simulated tongue is pressing
    this.device = null; // last frame from hardware
    this.calibrating = false;
    this._timer = null;
  }

  _emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  start() {
    if (this._timer) return;
    this.calibrate(300);
    this._timer = setInterval(() => this._tick(), TICK_MS);
  }

  stop() {
    clearInterval(this._timer);
    this._timer = null;
  }

  // Simulated calibration: keep the tongue off for `ms` while samples are collected.
  calibrate(ms = 1500) {
    if (this.source !== 'sim') return Promise.resolve();
    this.calibrating = true;
    this.pads.startCalibration();
    this._emit('calibration', { phase: 'start' });
    return new Promise((resolve) => {
      setTimeout(() => {
        this.pads.finishCalibration();
        this.calibrating = false;
        this._emit('calibration', { phase: 'done', baseline: this.pads.baseline.slice() });
        resolve();
      }, ms);
    });
  }

  setInput(mask) {
    this.inputMask = mask;
  }

  press(bits) {
    this.inputMask |= bits;
  }

  release(bits) {
    this.inputMask &= ~bits;
  }

  useDevice(on) {
    this.source = on ? 'device' : 'sim';
    this.engine.reset();
  }

  // Frame parsed from the firmware's serial or BLE telemetry.
  feedDevice(frame) {
    this.device = frame;
  }

  _tick() {
    const now = performance.now();
    let frame;
    if (this.source === 'device' && this.device) {
      const d = this.device;
      const level = d.raw.map((r, i) => {
        const span = Math.abs(d.base[i] - d.thr[i]) || 1;
        return Math.max(0, Math.abs(d.base[i] - r) / span);
      });
      frame = { raw: d.raw, thr: d.thr, base: d.base, level, mask: d.mask };
      this.engine.update(d.mask, now);
    } else {
      this.sensor.mask = this.calibrating ? 0 : this.inputMask;
      const raw = this.sensor.read();
      if (this.calibrating) this.pads.addCalibrationSample(raw);
      const mask = this.pads.update(raw, now);
      if (!this.calibrating) this.engine.update(mask, now);
      frame = {
        raw,
        thr: [0, 1, 2, 3].map((i) => this.pads.threshold(i)),
        base: this.pads.baseline.slice(),
        level: [0, 1, 2, 3].map((i) => this.pads.level(i)),
        mask,
      };
    }
    this._emit('frame', frame);
  }
}

// Keyboard and pointer input for the simulated tongue.
// Arrow keys (or WASD) press pads, Space is the flat press across both side pads.
const KEYMAP = {
  ArrowUp: 1 << PAD.UP,
  ArrowDown: 1 << PAD.DOWN,
  ArrowLeft: 1 << PAD.LEFT,
  ArrowRight: 1 << PAD.RIGHT,
  KeyW: 1 << PAD.UP,
  KeyS: 1 << PAD.DOWN,
  KeyA: 1 << PAD.LEFT,
  KeyD: 1 << PAD.RIGHT,
  Space: CHORD,
};

export function bindKeyboard(target, rig) {
  const down = (e) => {
    const bits = KEYMAP[e.code];
    if (!bits || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input, select, textarea, summary, [role="tab"]')) return;
    e.preventDefault();
    rig.press(bits);
  };
  const up = (e) => {
    const bits = KEYMAP[e.code];
    if (!bits) return;
    e.preventDefault();
    rig.release(bits);
  };
  const blur = () => rig.setInput(0);
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', blur, true);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('blur', blur, true);
  };
}

// Any element with data-bits="<mask>" becomes a press-and-hold pad (multi-touch friendly).
export function bindPointerPads(root, rig) {
  const active = new Map();
  const sync = () => {
    let m = 0;
    for (const b of active.values()) m |= b;
    rig.setInput(m);
  };
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-bits]');
    if (!el) return;
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    active.set(e.pointerId, Number(el.dataset.bits));
    sync();
  });
  const end = (e) => {
    if (active.delete(e.pointerId)) sync();
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('lostpointercapture', end);
}
