// Pad processing: a port of firmware/src/pads.cpp (filter, calibrate, threshold, debounce)
// plus a simulated sensor so the whole pipeline runs in the browser without hardware.

export const PAD_DEFAULTS = {
  polarity: 1, // 1 = capacitive touch (reading drops when touched), -1 = FSR (reading rises)
  touchRatio: 0.25, // threshold sits this fraction of the baseline away from it
  noiseMult: 4, // ...or this many times the measured noise, whichever is larger
  minDelta: 6, // ...and never closer than this many counts
  hysteresis: 0.7, // release threshold = this fraction of the press delta
  debounceMs: 25,
  filterAlpha: 0.4, // EMA on raw readings
  driftAlpha: 0.002, // slow baseline tracking while idle
};

export class PadProcessor {
  constructor(n = 4, opts = {}) {
    this.n = n;
    this.o = { ...PAD_DEFAULTS, ...opts };
    this.filtered = new Array(n).fill(0);
    this.baseline = new Array(n).fill(0);
    this.delta = new Array(n).fill(0); // press delta (counts away from baseline)
    this.state = new Array(n).fill(false);
    this.candidate = new Array(n).fill(false);
    this.candidateSince = new Array(n).fill(0);
    this.calibrated = false;
    this._cal = null;
  }

  // Feed idle samples; call finishCalibration() when done.
  startCalibration() {
    this._cal = Array.from({ length: this.n }, () => []);
  }

  addCalibrationSample(raw) {
    if (!this._cal) return;
    raw.forEach((v, i) => this._cal[i].push(v));
  }

  finishCalibration() {
    const o = this.o;
    this._cal.forEach((samples, i) => {
      const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
      const noise = samples.reduce((m, v) => Math.max(m, Math.abs(v - mean)), 0);
      this.baseline[i] = mean;
      this.filtered[i] = mean;
      this.delta[i] = Math.max(mean * o.touchRatio, noise * o.noiseMult, o.minDelta);
    });
    this._cal = null;
    this.calibrated = true;
    this.state.fill(false);
    this.candidate.fill(false);
  }

  setThreshold(i, absolute) {
    this.delta[i] = Math.max(this.o.minDelta, this.o.polarity * (this.baseline[i] - absolute));
  }

  threshold(i) {
    return this.baseline[i] - this.o.polarity * this.delta[i];
  }

  // 0 at baseline, 1 at threshold, >1 when pressed harder.
  level(i) {
    if (!this.delta[i]) return 0;
    return Math.max(0, (this.o.polarity * (this.baseline[i] - this.filtered[i])) / this.delta[i]);
  }

  update(raw, now) {
    const o = this.o;
    let mask = 0;
    for (let i = 0; i < this.n; i++) {
      this.filtered[i] += (raw[i] - this.filtered[i]) * o.filterAlpha;
      if (!this.calibrated) continue;
      const d = o.polarity * (this.baseline[i] - this.filtered[i]);
      const want = this.state[i] ? d > this.delta[i] * o.hysteresis : d > this.delta[i];
      if (want !== this.candidate[i]) {
        this.candidate[i] = want;
        this.candidateSince[i] = now;
      }
      if (this.candidate[i] !== this.state[i] && now - this.candidateSince[i] >= o.debounceMs) {
        this.state[i] = this.candidate[i];
      }
      if (!this.state[i] && !this.candidate[i] && Math.abs(d) < this.delta[i] * 0.5) {
        this.baseline[i] += (this.filtered[i] - this.baseline[i]) * o.driftAlpha;
      }
      if (this.state[i]) mask |= 1 << i;
    }
    return mask;
  }
}

// Fake ESP32 touchRead(): idle around 60 counts, ~22 when the tongue presses.
export class SimSensor {
  constructor(n = 4) {
    this.n = n;
    this.idle = [62, 58, 65, 60];
    this.pressed = [22, 20, 24, 21];
    this.value = this.idle.slice();
    this.mask = 0;
  }

  read() {
    const out = [];
    for (let i = 0; i < this.n; i++) {
      const target = this.mask & (1 << i) ? this.pressed[i] : this.idle[i];
      this.value[i] += (target - this.value[i]) * 0.35;
      const noise = (Math.random() + Math.random() + Math.random() - 1.5) * 1.6;
      out.push(Math.round(this.value[i] + noise));
    }
    return out;
  }
}
