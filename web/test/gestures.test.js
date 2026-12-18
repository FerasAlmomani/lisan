import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GestureEngine, PAD } from '../src/core/gestures.js';
import { PadProcessor, SimSensor } from '../src/core/pads.js';

const CHORD = (1 << PAD.LEFT) | (1 << PAD.RIGHT);
const UP = 1 << PAD.UP;

// Drives the engine with a timeline of [mask, durationMs] at 10 ms ticks.
function run(mode, timeline) {
  const events = [];
  const e = new GestureEngine({ mode }, (ev) => events.push(ev));
  let t = 0;
  for (const [mask, ms] of timeline) {
    for (let k = 0; k < ms; k += 10) {
      e.update(mask, t);
      t += 10;
    }
  }
  return { events, engine: e };
}

const of = (events, type) => events.filter((x) => x.type === type);

test('hold on the flat press clicks in mouse mode', () => {
  const { events } = run('mouse', [[0, 50], [CHORD, 600], [0, 50]]);
  assert.deepEqual(of(events, 'click'), [{ type: 'click', button: 'left' }]);
});

test('single tap is ignored, double tap right-clicks', () => {
  const single = run('mouse', [[0, 50], [CHORD, 120], [0, 600]]);
  assert.equal(of(single.events, 'click').length, 0);
  const dbl = run('mouse', [[0, 50], [CHORD, 120], [0, 120], [CHORD, 120], [0, 50]]);
  assert.deepEqual(of(dbl.events, 'click'), [{ type: 'click', button: 'right' }]);
});

test('long press switches mode and does not click', () => {
  const { events, engine } = run('mouse', [[0, 20], [CHORD, 1700], [0, 50]]);
  assert.equal(engine.mode, 'arrows');
  assert.equal(of(events, 'click').length, 0);
});

test('chess mode sends one arrow per press and Enter on hold', () => {
  const { events } = run('chess', [[UP, 500], [0, 50], [UP, 80], [0, 50], [CHORD, 600], [0, 50]]);
  const keys = of(events, 'key').map((k) => k.key);
  assert.deepEqual(keys, ['ArrowUp', 'ArrowUp', 'Enter']);
});

test('arrow mode auto-repeats while held', () => {
  const { events } = run('arrows', [[UP, 1000], [0, 20]]);
  assert.ok(of(events, 'key').length >= 5);
});

test('mouse speed accelerates while a pad is held', () => {
  const { events } = run('mouse', [[UP, 1500]]);
  const moves = of(events, 'move');
  assert.ok(moves.every((m) => m.dx === 0 && m.dy < 0));
  assert.ok(Math.abs(moves.at(-1).dy) > Math.abs(moves[0].dy));
});

test('a side pad joining within the chord window does not leak a direction', () => {
  const { events } = run('chess', [[1 << PAD.LEFT, 40], [CHORD, 600], [0, 50]]);
  const keys = of(events, 'key').map((k) => k.key);
  assert.deepEqual(keys, ['Enter']);
});

test('pad processor calibrates, detects presses and debounces', () => {
  const s = new SimSensor();
  const p = new PadProcessor(4);
  p.startCalibration();
  for (let i = 0; i < 60; i++) p.addCalibrationSample(s.read());
  p.finishCalibration();
  let t = 0;
  let mask = 0;
  s.mask = UP;
  for (let i = 0; i < 20; i++) mask = p.update(s.read(), (t += 10));
  assert.equal(mask, UP);
  s.mask = 0;
  for (let i = 0; i < 20; i++) mask = p.update(s.read(), (t += 10));
  assert.equal(mask, 0);
});
