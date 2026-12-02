/**
 * GameHub — Sudoku 9×9.
 *
 * 1. Une grille pleine est tirée au hasard (retour sur trace, chiffres mélangés).
 * 2. On retire des chiffres par paires symétriques tant que la solution reste UNIQUE.
 * Le niveau fixe le nombre de chiffres donnés visé.
 */
import { shuffle } from "../random-core.js";

export const LEVELS = [
  { id: "facile", label: "Facile", givens: 40 },
  { id: "moyen", label: "Moyen", givens: 32 },
  { id: "difficile", label: "Difficile", givens: 27 },
  { id: "expert", label: "Expert", givens: 23 },
];

const R = [], C = [], B = [];
for (let i = 0; i < 81; i++) {
  R[i] = (i / 9) | 0;
  C[i] = i % 9;
  B[i] = ((R[i] / 3) | 0) * 3 + ((C[i] / 3) | 0);
}
const ALL = 0x3fe; // bits 1..9

function bits(m) {
  let n = 0;
  while (m) { m &= m - 1; n++; }
  return n;
}

/**
 * Compte les solutions (s'arrête à `limit`).
 * @returns {{count:number, solution:number[]|null}}
 */
export function solve(grid, { limit = 2, random = false } = {}) {
  const a = grid.slice();
  const rows = new Array(9).fill(0), cols = new Array(9).fill(0), boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    const d = a[i];
    if (!d) continue;
    const b = 1 << d;
    if ((rows[R[i]] | cols[C[i]] | boxes[B[i]]) & b) return { count: 0, solution: null };
    rows[R[i]] |= b; cols[C[i]] |= b; boxes[B[i]] |= b;
  }
  let count = 0, solution = null;

  const rec = () => {
    let best = -1, bestMask = 0, bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (a[i]) continue;
      const m = ~(rows[R[i]] | cols[C[i]] | boxes[B[i]]) & ALL;
      const n = bits(m);
      if (n < bestN) {
        best = i; bestMask = m; bestN = n;
        if (n === 0) return false;
        if (n === 1) break;
      }
    }
    if (best < 0) {
      count++;
      if (!solution) solution = a.slice();
      return count >= limit;
    }
    let digits = [];
    for (let d = 1; d <= 9; d++) if (bestMask & (1 << d)) digits.push(d);
    if (random) digits = shuffle(digits);
    for (const d of digits) {
      const b = 1 << d;
      a[best] = d;
      rows[R[best]] |= b; cols[C[best]] |= b; boxes[B[best]] |= b;
      if (rec()) return true;
      rows[R[best]] &= ~b; cols[C[best]] &= ~b; boxes[B[best]] &= ~b;
      a[best] = 0;
    }
    return false;
  };
  rec();
  return { count, solution };
}

function carve(solution, target) {
  const puzzle = solution.slice();
  let givens = 81;
  // 1er passage : paires symétriques (grille plus jolie)
  for (const i of shuffle([...Array(41).keys()])) {
    if (givens <= target) break;
    const j = 80 - i;
    const keep = [puzzle[i], puzzle[j]];
    puzzle[i] = 0;
    puzzle[j] = 0;
    if (solve(puzzle, { limit: 2 }).count === 1) givens -= i === j ? 1 : 2;
    else { puzzle[i] = keep[0]; puzzle[j] = keep[1]; }
  }
  // 2e passage : case par case
  for (const i of shuffle([...Array(81).keys()])) {
    if (givens <= target) break;
    if (!puzzle[i]) continue;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (solve(puzzle, { limit: 2 }).count === 1) givens--;
    else puzzle[i] = keep;
  }
  return { puzzle, givens };
}

export function generate(level = "moyen") {
  const lv = LEVELS.find((l) => l.id === level) || LEVELS[1];
  let best = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const solution = solve(new Array(81).fill(0), { limit: 1, random: true }).solution;
    const { puzzle, givens } = carve(solution, lv.givens);
    if (!best || givens < best.givens) best = { game: "sudoku", level: lv.id, puzzle, solution, givens };
    if (givens <= lv.givens) break;
  }
  return best;
}

/** Cases en conflit (même chiffre deux fois dans une ligne, colonne ou bloc). */
export function conflicts(values) {
  const bad = new Set();
  for (let i = 0; i < 81; i++) {
    if (!values[i]) continue;
    for (let j = i + 1; j < 81; j++) {
      if (values[j] === values[i] && (R[i] === R[j] || C[i] === C[j] || B[i] === B[j])) {
        bad.add(i);
        bad.add(j);
      }
    }
  }
  return bad;
}

export const peers = (i, j) => R[i] === R[j] || C[i] === C[j] || B[i] === B[j];
