import './styles/base.css';
import './styles/sim.css';
import './styles/app.css';

import { Rig, bindKeyboard, bindPointerPads } from './core/rig.js';
import { MODES, PAD_NAMES, DEFAULTS } from './core/gestures.js';
import { SerialLink, BleLink } from './core/transport.js';
import { palateSVG, renderPalate } from './ui/palate.js';
import { describe } from './ui/simulator.js';
import { createChess } from './demos/chess.js';

const $ = (s) => document.querySelector(s);
const rig = new Rig({ mode: 'mouse' });
let link = null;

/* ---------- connection ---------- */
const status = $('#status');
function setStatus(text) {
  status.textContent = text;
}

async function connect(Kind, label) {
  if (!Kind.supported()) {
    setStatus(`${label} needs Chrome or Edge on desktop`);
    return;
  }
  try {
    await link?.disconnect();
    link = new Kind();
    link.addEventListener('frame', (e) => {
      const f = e.detail.frame;
      rig.feedDevice(f);
      if (f.mode && f.mode !== rig.engine.mode) rig.engine.setMode(f.mode);
    });
    link.addEventListener('event', (e) => addLog(`device: ${e.detail.name} ${e.detail.detail}`));
    link.addEventListener('log', (e) => addLog(`# ${e.detail.text}`));
    link.addEventListener('close', () => {
      rig.useDevice(false);
      setStatus('Disconnected · simulation');
    });
    await link.connect();
    rig.useDevice(true);
    setStatus(`Connected over ${label}`);
  } catch (err) {
    setStatus(err?.name === 'NotFoundError' ? 'No device chosen' : `Could not connect: ${err?.message ?? err}`);
  }
}

$('#btn-serial').addEventListener('click', () => connect(SerialLink, 'USB'));
$('#btn-ble').addEventListener('click', () => connect(BleLink, 'Bluetooth'));
$('#btn-sim').addEventListener('click', async () => {
  await link?.disconnect();
  link = null;
  rig.useDevice(false);
  setStatus('Simulation');
});
const send = (cmd) => (rig.source === 'device' ? link?.send(cmd) : undefined);

/* ---------- live pads ---------- */
$('#palate').innerHTML = palateSVG();
const svg = $('#palate svg');
const meters = $('#meters');
meters.innerHTML = PAD_NAMES.map(
  (n, i) => `<div class="meter" data-i="${i}">
      <span class="meter-name mono">${n}</span>
      <span class="meter-bar"><span class="meter-fill"></span><span class="meter-thr"></span></span>
      <span class="meter-val mono">-</span>
    </div>`,
).join('');
const meterEls = [...meters.querySelectorAll('.meter')].map((m) => ({
  root: m,
  fill: m.querySelector('.meter-fill'),
  val: m.querySelector('.meter-val'),
}));

const SCALE = 1.6; // bar shows up to 1.6x the threshold depth
rig.addEventListener('frame', (e) => {
  const f = e.detail;
  renderPalate(svg, f);
  meterEls.forEach((m, i) => {
    m.fill.style.transform = `scaleX(${Math.min(1, f.level[i] / SCALE).toFixed(3)})`;
    m.root.classList.toggle('on', !!(f.mask & (1 << i)));
    m.val.textContent = `${Math.round(f.raw[i])} / ${Math.round(f.thr[i])}`;
  });
  if (cal.collect) cal.collect(f);
});
meters.style.setProperty('--thr', `${(100 / SCALE).toFixed(1)}%`);

const modes = $('#modes');
modes.innerHTML = MODES.map((m) => `<button type="button" role="radio" data-mode="${m}">${m}</button>`).join('');
function setModeUI(m) {
  modes.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === m)));
}
modes.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  rig.engine.setMode(b.dataset.mode);
  send(`M${MODES.indexOf(b.dataset.mode)}`);
});
setModeUI(rig.engine.mode);

bindKeyboard(document, rig);
bindPointerPads($('#live'), rig);

/* ---------- calibration wizard ---------- */
const cal = { collect: null, result: null };
const calPrompt = $('#cal-prompt');
const calSteps = $('#cal-steps');
const calBody = $('#cal-table tbody');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stepUI(name) {
  calSteps.querySelectorAll('li').forEach((li) => li.classList.toggle('current', li.dataset.step === name));
}

async function collectFor(ms, fn) {
  cal.collect = fn;
  await sleep(ms);
  cal.collect = null;
}

$('#cal-start').addEventListener('click', async () => {
  const btn = $('#cal-start');
  btn.disabled = true;
  $('#cal-apply').disabled = true;
  calBody.innerHTML = '';

  stepUI('rest');
  calPrompt.textContent = 'Keep your tongue off the pads… measuring the resting baseline.';
  if (rig.source === 'sim') rig.calibrate(1800);
  else send('c');
  const sums = [0, 0, 0, 0];
  let n = 0;
  await sleep(300);
  await collectFor(1400, (f) => {
    f.raw.forEach((v, i) => (sums[i] += v));
    n++;
  });
  await sleep(200);
  const base = sums.map((s) => s / Math.max(1, n));

  stepUI('press');
  const pressed = [];
  for (let i = 0; i < 4; i++) {
    calPrompt.innerHTML = `Press <strong>${PAD_NAMES[i].toUpperCase()}</strong> and hold it…`;
    svg.querySelectorAll('.pad').forEach((g, k) => g.classList.toggle('prompt', k === i));
    let peak = base[i];
    await collectFor(2200, (f) => {
      if (Math.abs(f.raw[i] - base[i]) > Math.abs(peak - base[i])) peak = f.raw[i];
    });
    pressed.push(peak);
    calPrompt.textContent = 'Release.';
    await sleep(500);
  }
  svg.querySelectorAll('.pad').forEach((g) => g.classList.remove('prompt'));

  stepUI('done');
  const thr = base.map((b, i) => Math.round(b + (pressed[i] - b) * 0.5));
  const weak = base.map((b, i) => Math.abs(pressed[i] - b) < 6);
  cal.result = thr;
  calBody.innerHTML = PAD_NAMES.map(
    (name, i) =>
      `<tr class="${weak[i] ? 'weak' : ''}"><td class="mono">${name}</td><td>${base[i].toFixed(1)}</td><td>${Math.round(pressed[i])}</td><td>${thr[i]}${weak[i] ? ' · no clear press detected' : ''}</td></tr>`,
  ).join('');
  calPrompt.textContent = weak.some(Boolean)
    ? 'Some pads barely changed. Check the wiring or press harder, then run it again.'
    : 'Looks good. Thresholds sit halfway between rest and press.';
  $('#cal-apply').disabled = weak.every(Boolean);
  btn.disabled = false;
  btn.textContent = 'Run again';
});

$('#cal-apply').addEventListener('click', () => {
  if (!cal.result) return;
  cal.result.forEach((t, i) => {
    if (rig.source === 'sim') rig.pads.setThreshold(i, t);
    else send(`T${i}=${t}`);
  });
  calPrompt.textContent = rig.source === 'sim' ? 'Applied to the simulator.' : 'Sent to the device (lost on reboot unless saved with "w").';
  if (rig.source === 'device') send('w');
});

/* ---------- gesture tester ---------- */
const COUNTED = ['tap', 'double', 'hold', 'long'];
const counts = Object.fromEntries(COUNTED.map((k) => [k, 0]));
const counters = $('#counters');
counters.innerHTML = COUNTED.map(
  (k) => `<div class="counter"><span class="counter-n" data-k="${k}">0</span><span class="counter-k mono">${k === 'long' ? 'long press' : k === 'double' ? 'double tap' : k}</span></div>`,
).join('');
const log = $('#log');
function addLog(text) {
  const li = document.createElement('li');
  li.textContent = text;
  log.prepend(li);
  while (log.children.length > 8) log.lastChild.remove();
}

const SLIDERS = [
  { key: 'holdMs', def: 'HOLD_MS', cmd: 'hold', min: 200, max: 1200, step: 10 },
  { key: 'longPressMs', def: 'LONG_PRESS_MS', cmd: 'long', min: 800, max: 3000, step: 50 },
  { key: 'doubleTapGapMs', def: 'DOUBLE_TAP_GAP_MS', cmd: 'gap', min: 150, max: 800, step: 10 },
  { key: 'tapMaxMs', def: 'TAP_MAX_MS', cmd: 'tap', min: 100, max: 500, step: 10 },
  { key: 'speed', def: 'MOUSE_SPEED', cmd: 'speed', min: 1, max: 10, step: 0.5 },
  { key: 'accel', def: 'MOUSE_ACCEL', cmd: 'accel', min: 0, max: 6, step: 0.25 },
];
const sliders = $('#sliders');
sliders.innerHTML = SLIDERS.map(
  (s) => `<label class="slider"><span class="mono">${s.def}</span>
    <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${DEFAULTS[s.key]}" data-key="${s.key}">
    <output class="mono">${DEFAULTS[s.key]}</output></label>`,
).join('');
const cfg = $('#cfg');
function renderCfg() {
  cfg.textContent = SLIDERS.map((s) => `#define ${s.def.padEnd(18)} ${rig.engine.o[s.key]}`).join('\n');
}
sliders.addEventListener('input', (e) => {
  const input = e.target.closest('input');
  if (!input) return;
  const s = SLIDERS.find((x) => x.key === input.dataset.key);
  const v = Number(input.value);
  rig.engine.set({ [s.key]: v });
  input.nextElementSibling.textContent = v;
  send(`set ${s.cmd} ${v}`);
  renderCfg();
});
renderCfg();

/* ---------- trainers ---------- */
const chess = createChess($('#chess'));
let tab = 'chess';
document.querySelectorAll('[role="tab"]').forEach((t) =>
  t.addEventListener('click', () => {
    tab = t.dataset.tab;
    document.querySelectorAll('[role="tab"]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
    document.querySelectorAll('.tabpanel').forEach((p) => (p.hidden = p.dataset.panel !== tab));
    const m = tab === 'chess' ? 'chess' : 'mouse';
    rig.engine.setMode(m);
    send(`M${MODES.indexOf(m)}`);
  }),
);

const area = $('#targets');
const target = $('#target');
const tpointer = $('#tpointer');
const tscore = $('#tscore');
const T = { x: 0.5, y: 0.5, running: false, hits: 0, misses: 0, t0: 0, times: [] };
function placeTarget() {
  target.style.left = `${10 + Math.random() * 80}%`;
  target.style.top = `${15 + Math.random() * 70}%`;
  target.hidden = false;
}
function drawPointer() {
  const r = area.getBoundingClientRect();
  tpointer.style.transform = `translate(${T.x * r.width}px, ${T.y * r.height}px)`;
}
function targetClick() {
  if (!T.running) {
    Object.assign(T, { running: true, hits: 0, misses: 0, times: [], t0: performance.now() });
    placeTarget();
    tscore.textContent = 'Go. 0 / 10';
    return;
  }
  const a = area.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const px = a.left + T.x * a.width;
  const py = a.top + T.y * a.height;
  const cx = b.left + b.width / 2;
  const cy = b.top + b.height / 2;
  if (Math.hypot(px - cx, py - cy) <= b.width / 2 + 4) {
    const now = performance.now();
    T.times.push(now - T.t0);
    T.t0 = now;
    T.hits++;
    if (T.hits >= 10) {
      T.running = false;
      target.hidden = true;
      const avg = T.times.reduce((x, y) => x + y, 0) / T.times.length / 1000;
      tscore.textContent = `Done: 10 targets, ${avg.toFixed(1)} s average, ${T.misses} missed clicks. Hold to play again.`;
      return;
    }
    placeTarget();
  } else {
    T.misses++;
  }
  tscore.textContent = `${T.hits} / 10 · ${T.misses} missed`;
}

/* ---------- event routing ---------- */
rig.addEventListener('gesture', (ev) => {
  const e = ev.detail;
  const text = describe(e);
  if (text) addLog(text);
  if (e.type === 'gesture' && e.name in counts) {
    counts[e.name]++;
    counters.querySelector(`[data-k="${e.name}"]`).textContent = counts[e.name];
  }
  if (e.type === 'mode') setModeUI(e.mode);
  if (e.type === 'key' && tab === 'chess') chess.handle(e);
  if (tab === 'targets') {
    if (e.type === 'move') {
      const r = area.getBoundingClientRect();
      T.x = Math.min(1, Math.max(0, T.x + e.dx / r.width));
      T.y = Math.min(1, Math.max(0, T.y + e.dy / r.height));
      drawPointer();
    }
    if (e.type === 'click' && e.button === 'left') targetClick();
  }
});

rig.engine.setMode('chess');
rig.start();
requestAnimationFrame(drawPointer);
window.addEventListener('resize', drawPointer);
