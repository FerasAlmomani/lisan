// A small mate-in-one trainer driven only by chess-mode output:
// arrow keys move the square cursor, Enter picks up / drops, Escape cancels.
// Same keys the firmware sends to chess.com in chess mode.

const PUZZLES = [
  { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1', solution: 'a1a8', hint: 'The back rank is sealed by its own pawns.' },
  { fen: '5k2/8/5K2/8/8/8/8/7R', solution: 'h1h8', hint: 'Your king already covers the escape squares.' },
  { fen: '3qkb2/3p1p2/8/4p2Q/2B5/8/8/4K3', solution: 'h5f7', hint: 'f7 is guarded only by the king.' },
];

const GLYPH = {
  // Filled glyphs for both sides; CSS colours the white pieces.
  K: '\u265A', Q: '\u265B', R: '\u265C', B: '\u265D', N: '\u265E', P: '\u265F',
  k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F',
};
const FILES = 'abcdefgh';

function parse(fen) {
  return fen.split('/').map((row) => {
    const out = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push(null);
      else out.push(ch);
    }
    return out;
  });
}

const sq = (r, c) => `${FILES[c]}${8 - r}`;

export function createChess(root, { onStatus } = {}) {
  let index = 0;
  let board;
  let cursor;
  let selected;
  let solved;
  let solvedCount = 0;

  root.classList.add('chess');
  root.innerHTML = `
    <div class="chess-board" role="grid" aria-label="Chess puzzle board"></div>
    <div class="chess-meta">
      <p class="chess-title"></p>
      <p class="chess-status" aria-live="polite"></p>
      <button type="button" class="chess-next">Next puzzle</button>
    </div>`;
  const grid = root.querySelector('.chess-board');
  const title = root.querySelector('.chess-title');
  const status = root.querySelector('.chess-status');
  root.querySelector('.chess-next').addEventListener('click', () => load(index + 1));

  const cells = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const d = document.createElement('div');
      d.className = `sq ${(r + c) % 2 ? 'dark' : 'light'}`;
      d.setAttribute('role', 'gridcell');
      grid.appendChild(d);
      cells.push(d);
    }
  }

  function say(text, tone = '') {
    status.textContent = text;
    status.dataset.tone = tone;
    onStatus?.(text, tone);
  }

  function load(i) {
    index = ((i % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
    board = parse(PUZZLES[index].fen);
    cursor = { r: 6, c: 4 };
    selected = null;
    solved = false;
    title.textContent = `Puzzle ${index + 1} of ${PUZZLES.length} · White to move, mate in one`;
    say('Move the cursor with the pads. Hold a flat press to pick up a piece.');
    draw();
  }

  function draw() {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const d = cells[r * 8 + c];
        const p = board[r][c];
        d.textContent = p ? GLYPH[p] + '\uFE0E' : '';
        d.classList.toggle('white', !!p && p === p.toUpperCase());
        d.classList.toggle('cursor', cursor.r === r && cursor.c === c);
        d.classList.toggle('picked', !!selected && selected.r === r && selected.c === c);
        d.setAttribute('aria-label', `${sq(r, c)}${p ? ' ' + p : ''}`);
      }
    }
  }

  function enter() {
    if (solved) return load(index + 1);
    const { r, c } = cursor;
    if (!selected) {
      const p = board[r][c];
      if (p && p === p.toUpperCase()) {
        selected = { r, c };
        say(`Picked up the piece on ${sq(r, c)}. Move to a square and hold again.`);
      } else {
        say('Pick one of your (white) pieces first.');
      }
    } else if (selected.r === r && selected.c === c) {
      selected = null;
      say('Put it back.');
    } else {
      const move = sq(selected.r, selected.c) + sq(r, c);
      if (move === PUZZLES[index].solution) {
        board[r][c] = board[selected.r][selected.c];
        board[selected.r][selected.c] = null;
        solved = true;
        solvedCount++;
        say(`Checkmate. ${move.slice(0, 2)} to ${move.slice(2)}. Hold again for the next puzzle.`, 'win');
      } else {
        say(`Not mate. Hint: ${PUZZLES[index].hint}`, 'miss');
      }
      selected = null;
    }
    draw();
  }

  function handle(e) {
    if (e.type !== 'key') return;
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (step) {
      cursor = { r: Math.min(7, Math.max(0, cursor.r + step[0])), c: Math.min(7, Math.max(0, cursor.c + step[1])) };
      draw();
    } else if (e.key === 'Enter') {
      enter();
    } else if (e.key === 'Escape' && selected) {
      selected = null;
      say('Cancelled.');
      draw();
    }
  }

  load(0);
  return { handle, get solved() { return solvedCount; } };
}
