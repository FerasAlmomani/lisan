// Gesture engine: a line-for-line port of firmware/src/gestures.cpp.
// The browser simulator and the hardware gesture tester both run this,
// so what you feel in the demo is what the ESP32 does on the device.

export const PAD = { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 };
export const PAD_NAMES = ['up', 'down', 'left', 'right'];
export const MODES = ['mouse', 'arrows', 'chess'];

const ARROW = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const DIR = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

export const DEFAULTS = {
  chordMask: (1 << PAD.LEFT) | (1 << PAD.RIGHT), // flat press across both sides = action
  chordWindowMs: 70, // side pad waits this long for its partner before acting as a direction
  tapMaxMs: 300, // chord shorter than this is a tap
  holdMs: 450, // chord between holdMs and longPressMs = hold (primary action)
  longPressMs: 1500, // chord held this long = switch mode
  doubleTapGapMs: 380, // second tap within this gap = double tap
  repeatDelayMs: 400, // arrow mode: auto-repeat starts after
  repeatIntervalMs: 110, // arrow mode: auto-repeat interval
  speed: 3, // mouse: base px per tick
  accel: 2.0, // mouse: speed multiplier gained per second of holding
  maxSpeed: 16, // mouse: px per tick ceiling
};

// What each gesture does in each mode. Mirrors ACTIONS[] in firmware/include/config.h.
export const ACTIONS = {
  mouse: { hold: { type: 'click', button: 'left' }, double: { type: 'click', button: 'right' } },
  arrows: { hold: { type: 'key', key: ' ' }, double: { type: 'key', key: 'Enter' } },
  chess: { hold: { type: 'key', key: 'Enter' }, double: { type: 'key', key: 'Escape' } },
};

export class GestureEngine {
  constructor(opts = {}, emit = () => {}) {
    this.o = { ...DEFAULTS, ...opts };
    this.emit = emit;
    this.modeIndex = MODES.indexOf(opts.mode ?? 'mouse');
    if (this.modeIndex < 0) this.modeIndex = 0;
    this.reset();
  }

  get mode() {
    return MODES[this.modeIndex];
  }

  setMode(mode) {
    const i = MODES.indexOf(mode);
    if (i >= 0 && i !== this.modeIndex) {
      this.modeIndex = i;
      this.reset();
      this.emit({ type: 'mode', mode: this.mode });
    }
  }

  set(opts) {
    Object.assign(this.o, opts);
  }

  reset() {
    this.chordActive = false;
    this.chordStart = 0;
    this.longFired = false;
    this.lastTapAt = 0;
    this.lockUntilRelease = false;
    this.dirStart = [0, 0, 0, 0];
    this.fired = [false, false, false, false];
    this.nextRepeat = [0, 0, 0, 0];
    this.accX = 0;
    this.accY = 0;
  }

  update(mask, now) {
    const o = this.o;
    const chord = (mask & o.chordMask) === o.chordMask;

    // After a chord, ignore everything until the tongue fully lifts off.
    if (this.lockUntilRelease) {
      if (mask === 0) this.lockUntilRelease = false;
      return;
    }

    if (chord) {
      if (!this.chordActive) {
        this.chordActive = true;
        this.chordStart = now;
        this.longFired = false;
        this.dirStart = [0, 0, 0, 0];
        this.fired = [false, false, false, false];
        this.emit({ type: 'gesture', name: 'press' });
      }
      if (!this.longFired && now - this.chordStart >= o.longPressMs) {
        this.longFired = true;
        this.emit({ type: 'gesture', name: 'long' });
        this.modeIndex = (this.modeIndex + 1) % MODES.length;
        this.emit({ type: 'mode', mode: this.mode });
      }
      return;
    }

    if (this.chordActive) {
      this.chordActive = false;
      const d = now - this.chordStart;
      this.lockUntilRelease = mask !== 0;
      if (this.longFired) return;
      if (d >= o.holdMs) {
        this.emit({ type: 'gesture', name: 'hold' });
        this.emit({ ...ACTIONS[this.mode].hold });
        this.lastTapAt = 0;
      } else if (d <= o.tapMaxMs) {
        if (this.lastTapAt && now - this.lastTapAt <= o.doubleTapGapMs) {
          this.emit({ type: 'gesture', name: 'double' });
          this.emit({ ...ACTIONS[this.mode].double });
          this.lastTapAt = 0;
        } else {
          // A single tap does nothing on purpose: speaking and swallowing brush the palate.
          this.emit({ type: 'gesture', name: 'tap' });
          this.lastTapAt = now;
        }
      }
      return;
    }

    let vx = 0;
    let vy = 0;
    for (let i = 0; i < 4; i++) {
      const bit = 1 << i;
      const isChordPad = (o.chordMask & bit) !== 0;
      if (mask & bit) {
        if (!this.dirStart[i]) this.dirStart[i] = now;
        const held = now - this.dirStart[i];
        if (isChordPad && held < o.chordWindowMs) continue;
        if (this.mode === 'mouse') {
          const v = Math.min(o.maxSpeed, o.speed * (1 + (o.accel * held) / 1000));
          vx += DIR[i][0] * v;
          vy += DIR[i][1] * v;
          this.fired[i] = true;
        } else if (!this.fired[i]) {
          this.fired[i] = true;
          this.nextRepeat[i] = now + o.repeatDelayMs;
          this.emit({ type: 'key', key: ARROW[i] });
        } else if (this.mode === 'arrows' && now >= this.nextRepeat[i]) {
          this.nextRepeat[i] += o.repeatIntervalMs;
          this.emit({ type: 'key', key: ARROW[i] });
        }
      } else if (this.dirStart[i]) {
        // Quick side-pad tap that ended inside the chord window: still one step.
        if (!this.fired[i]) {
          if (this.mode === 'mouse') {
            vx += DIR[i][0] * o.speed;
            vy += DIR[i][1] * o.speed;
          } else {
            this.emit({ type: 'key', key: ARROW[i] });
          }
        }
        this.dirStart[i] = 0;
        this.fired[i] = false;
      }
    }

    if (vx || vy) {
      this.accX += vx;
      this.accY += vy;
      const dx = Math.trunc(this.accX);
      const dy = Math.trunc(this.accY);
      this.accX -= dx;
      this.accY -= dy;
      if (dx || dy) this.emit({ type: 'move', dx, dy });
    }
  }
}
