// Top-down view of the mouthpiece: the upper arch with four pads.
// Front teeth at the top. Each pad is a press-and-hold target (data-bits).

const PADS = [
  { name: 'Up', cx: 100, cy: 78, rx: 26, ry: 15, rot: 0 },
  { name: 'Down', cx: 100, cy: 164, rx: 28, ry: 15, rot: 0 },
  { name: 'Left', cx: 62, cy: 118, rx: 14, ry: 28, rot: -90 },
  { name: 'Right', cx: 138, cy: 118, rx: 14, ry: 28, rot: 90 },
];

export function palateSVG({ label = 'Mouthpiece pads' } = {}) {
  const pads = PADS.map(
    (p, i) => `
    <g class="pad" data-pad="${i}" data-bits="${1 << i}" role="button" aria-label="${p.name} pad">
      <ellipse class="pad-hit" cx="${p.cx}" cy="${p.cy}" rx="${p.rx + 10}" ry="${p.ry + 10}"/>
      <ellipse class="pad-ring" cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}"/>
      <ellipse class="pad-fill" cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}"/>
      <text class="pad-label" x="${p.cx}" y="${p.cy}" transform="rotate(${p.rot} ${p.cx} ${p.cy})" text-anchor="middle" dominant-baseline="central">${p.name}</text>
    </g>`,
  ).join('');
  return `<svg class="palate" viewBox="0 0 200 210" role="group" aria-label="${label}">
    <path class="arch" d="M30 196 C20 120 28 40 100 22 C172 40 180 120 170 196"/>
    <path class="arch-inner" d="M52 192 C44 128 54 70 100 56 C146 70 156 128 148 192"/>
    ${pads}
  </svg>`;
}

export function renderPalate(svg, frame) {
  const groups = svg.querySelectorAll('.pad');
  groups.forEach((g, i) => {
    const lvl = Math.min(1.4, frame.level[i] || 0);
    g.style.setProperty('--lvl', (lvl / 1.4).toFixed(3));
    g.classList.toggle('on', !!(frame.mask & (1 << i)));
  });
}
