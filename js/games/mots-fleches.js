/**
 * GameHub — Mots fléchés.
 *
 * Les mots du dictionnaire sont posés un à un en se croisant. Chaque mot part juste après
 * sa case définition (à sa gauche s'il est horizontal, au-dessus s'il est vertical) ;
 * une case définition peut porter deux définitions (→ et ↓).
 * Deux lettres ne se touchent jamais sans former un mot du dictionnaire.
 * Plusieurs grilles sont tentées, on garde la plus remplie.
 */
import { WORDS } from "./dictionnaire.js";
import { shuffle, randInt, chance } from "../random-core.js";

export const LEVELS = [
  { id: "facile", label: "Facile", rows: 8, cols: 8, words: 16, reveal: 0.25, hard: false },
  { id: "moyen", label: "Moyen", rows: 10, cols: 10, words: 24, reveal: 0.1, hard: false },
  { id: "difficile", label: "Difficile", rows: 12, cols: 12, words: 34, reveal: 0, hard: true },
];

const H = 1, V = 2;
const now = () => (globalThis.performance ? performance.now() : Date.now());

function attempt(R, C, maxWords) {
  const letter = Array.from({ length: R }, () => Array(C).fill(""));
  const dirs = Array.from({ length: R }, () => Array(C).fill(0));
  const clue = Array.from({ length: R }, () => Array(C).fill(null));
  const placed = [];
  const used = new Set();
  const inb = (r, c) => r >= 0 && c >= 0 && r < R && c < C;

  const canPlace = (word, r, c, dir) => {
    const [dr, dc] = dir === H ? [0, 1] : [1, 0];
    const L = word.length;
    const pr = r - dr, pc = c - dc;
    if (!inb(pr, pc) || letter[pr][pc]) return -1;
    if (clue[pr][pc] && clue[pr][pc][dir]) return -1;
    if (!inb(r + dr * (L - 1), c + dc * (L - 1))) return -1;
    const er = r + dr * L, ec = c + dc * L;
    if (inb(er, ec) && letter[er][ec]) return -1;
    let cross = 0;
    for (let k = 0; k < L; k++) {
      const rr = r + dr * k, cc = c + dc * k;
      if (clue[rr][cc]) return -1;
      const ch = letter[rr][cc];
      if (ch) {
        if (ch !== word[k] || dirs[rr][cc] & dir) return -1;
        cross++;
      } else {
        if (inb(rr + dc, cc + dr) && letter[rr + dc][cc + dr]) return -1;
        if (inb(rr - dc, cc - dr) && letter[rr - dc][cc - dr]) return -1;
      }
    }
    return cross;
  };

  const place = (entry, r, c, dir) => {
    const [dr, dc] = dir === H ? [0, 1] : [1, 0];
    const w = entry.word;
    for (let k = 0; k < w.length; k++) {
      letter[r + dr * k][c + dc * k] = w[k];
      dirs[r + dr * k][c + dc * k] |= dir;
    }
    const pr = r - dr, pc = c - dc;
    clue[pr][pc] ??= {};
    clue[pr][pc][dir] = placed.length + 1;
    placed.push({ entry, r, c, dir });
    used.add(w);
  };

  const pool = shuffle(WORDS.filter((e) => e.word.length <= Math.max(R, C) - 1));
  const longOnes = pool.filter((e) => e.word.length >= Math.ceil(C / 2) && e.word.length <= C - 1);
  const first = longOnes[0] || pool[0];
  const fr = randInt(R);
  const fc = 1 + randInt(C - first.word.length);
  if (canPlace(first.word, fr, fc, H) < 0) return null;
  place(first, fr, fc, H);

  while (placed.length < maxWords) {
    const cands = [];
    const cells = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (letter[r][c] && dirs[r][c] !== (H | V)) cells.push([r, c]);
    const sample = shuffle(pool.filter((e) => !used.has(e.word))).slice(0, 160);
    for (const e of sample) {
      const w = e.word;
      for (const [r, c] of cells) {
        const dir = dirs[r][c] === H ? V : H;
        const [dr, dc] = dir === H ? [0, 1] : [1, 0];
        for (let k = 0; k < w.length; k++) {
          if (w[k] !== letter[r][c]) continue;
          const sr = r - dr * k, sc = c - dc * k;
          const cross = canPlace(w, sr, sc, dir);
          if (cross > 0) cands.push({ e, r: sr, c: sc, dir, score: cross * 4 + w.length + randInt(3) });
        }
      }
    }
    if (!cands.length) break;
    cands.sort((a, b) => b.score - a.score);
    const top = cands[chance(0.7) ? 0 : randInt(Math.min(3, cands.length))];
    place(top.e, top.r, top.c, top.dir);
  }
  return { letter, clue, placed, R, C };
}

export function generate(level = "moyen", budgetMs = 700) {
  const lv = LEVELS.find((l) => l.id === level) || LEVELS[1];
  const deadline = now() + budgetMs;
  let best = null;
  while (!best || now() < deadline) {
    const a = attempt(lv.rows, lv.cols, lv.words);
    if (!a) continue;
    // Recadrage sur ce qui est utilisé
    let r0 = a.R, r1 = -1, c0 = a.C, c1 = -1;
    for (let r = 0; r < a.R; r++)
      for (let c = 0; c < a.C; c++)
        if (a.letter[r][c] || a.clue[r][c]) { r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); }
    let letters = 0;
    for (const row of a.letter) for (const ch of row) if (ch) letters++;
    const area = (r1 - r0 + 1) * (c1 - c0 + 1);
    const score = letters / area + a.placed.length / lv.words;
    if (!best || score > best.score) best = { a, r0, r1, c0, c1, score };
  }
  return pack(best, lv);
}

function pack({ a, r0, r1, c0, c1 }, lv) {
  const rows = r1 - r0 + 1, cols = c1 - c0 + 1;
  // Numérotation dans l'ordre de lecture des cases définition (→ avant ↓)
  const order = a.placed
    .map((p, i) => {
      const [dr, dc] = p.dir === H ? [0, 1] : [1, 0];
      return { ...p, i, cr: p.r - dr, cc: p.c - dc };
    })
    .sort((x, y) => x.cr - y.cr || x.cc - y.cc || x.dir - y.dir);
  const words = order.map((p, n) => ({
    n: n + 1,
    dir: p.dir === H ? "right" : "down",
    r: p.r - r0,
    c: p.c - c0,
    len: p.entry.word.length,
    answer: p.entry.word,
    def: lv.hard ? p.entry.hard : p.entry.easy,
  }));
  const grid = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const ch = a.letter[r + r0][c + c0];
      if (ch) return { t: "L", sol: ch };
      if (a.clue[r + r0][c + c0]) return { t: "D", right: null, down: null };
      return { t: "X" };
    })
  );
  for (const w of words) {
    const [dr, dc] = w.dir === "right" ? [0, 1] : [1, 0];
    grid[w.r - dr][w.c - dc][w.dir] = w.n;
  }
  // Lettres offertes selon le niveau
  if (lv.reveal > 0) {
    const letters = [];
    grid.forEach((row, r) => row.forEach((cell, c) => cell.t === "L" && letters.push(cell)));
    shuffle(letters).slice(0, Math.round(letters.length * lv.reveal)).forEach((cell) => (cell.given = true));
  }
  return { game: "mots-fleches", level: lv.id, rows, cols, grid, words };
}

/** Mots qui passent par une case. */
export function wordsAt(puzzle, r, c) {
  return puzzle.words.filter((w) => {
    const [dr, dc] = w.dir === "right" ? [0, 1] : [1, 0];
    const k = dr ? r - w.r : c - w.c;
    return k >= 0 && k < w.len && (dr ? c === w.c : r === w.r);
  });
}

/** Cases d'un mot. */
export function cellsOf(w) {
  const [dr, dc] = w.dir === "right" ? [0, 1] : [1, 0];
  return Array.from({ length: w.len }, (_, k) => [w.r + dr * k, w.c + dc * k]);
}
