/**
 * GameHub — Kakuro.
 *
 * 1. Un motif symétrique de cases noires est tiré : chaque suite blanche fait au moins 2 cases,
 *    toutes les cases blanches se touchent.
 * 2. Les cases blanches sont remplies au hasard (chiffres 1 à 9, jamais deux fois dans une suite).
 * 3. Les sommes en sont déduites. Un solveur cherche une deuxième solution : tant qu'il en trouve,
 *    on donne le chiffre d'une case où les deux solutions diffèrent. La grille finale est UNIQUE.
 * La vérification du joueur se fait par les règles (sommes et chiffres distincts) :
 * toute solution correcte est acceptée.
 */
import { chance, shuffle, popcount } from "../random-core.js";

export const LEVELS = [
  { id: "facile", label: "Facile", size: 6, density: 0.18, minWhite: 0.6, maxGiven: 0, budget: 900 },
  { id: "moyen", label: "Moyen", size: 8, density: 0.22, minWhite: 0.58, maxGiven: 2, budget: 1500 },
  { id: "difficile", label: "Difficile", size: 10, density: 0.24, minWhite: 0.56, maxGiven: 4, budget: 2200 },
];

/* combos[L][S] : masques des ensembles de L chiffres distincts de somme S */
const COMBOS = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
for (let m = 0; m < 512; m++) {
  let sum = 0, len = 0;
  for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) { sum += d; len++; }
  COMBOS[len][sum].push(m << 1); // bit d = chiffre d
}

const EXT = [0, 2, 1, 0, 0, 0, 0, 0, 1, 2];
const now = () => (globalThis.performance ? performance.now() : Date.now());

/* ---------- Motif ---------- */

function makePattern(S, density, minWhite) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const black = Array.from({ length: S }, (_, r) => Array.from({ length: S }, (_, c) => r === 0 || c === 0));
    for (let r = 1; r < S; r++)
      for (let c = 1; c < S; c++) {
        const mr = S - r, mc = S - c;
        if (r * S + c > mr * S + mc) continue;
        const b = chance(density);
        black[r][c] = b;
        black[mr][mc] = b;
      }
    // Pas de suite d'une seule case : on noircit jusqu'à stabilité
    let changed = true;
    while (changed) {
      changed = false;
      for (let r = 1; r < S; r++)
        for (let c = 1; c < S; c++) {
          if (black[r][c]) continue;
          const h = runLen(black, r, c, 0, 1), v = runLen(black, r, c, 1, 0);
          if (h < 2 || v < 2) {
            black[r][c] = true;
            black[S - r][S - c] = true;
            changed = true;
          }
        }
    }
    let white = 0;
    for (let r = 1; r < S; r++) for (let c = 1; c < S; c++) if (!black[r][c]) white++;
    if (white < minWhite * (S - 1) * (S - 1)) continue;
    if (!connected(black, S, white)) continue;
    return black;
  }
  return null;
}

function runLen(black, r, c, dr, dc) {
  let n = 1, rr = r - dr, cc = c - dc;
  while (black[rr]?.[cc] === false) { n++; rr -= dr; cc -= dc; }
  rr = r + dr; cc = c + dc;
  while (black[rr]?.[cc] === false) { n++; rr += dr; cc += dc; }
  return n;
}

function connected(black, S, white) {
  let start = null;
  for (let r = 1; r < S && !start; r++) for (let c = 1; c < S; c++) if (!black[r][c]) { start = [r, c]; break; }
  if (!start) return false;
  const seen = new Set([start.join()]);
  const stack = [start];
  while (stack.length) {
    const [r, c] = stack.pop();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc, k = rr + "," + cc;
      if (black[rr]?.[cc] === false && !seen.has(k)) { seen.add(k); stack.push([rr, cc]); }
    }
  }
  return seen.size === white;
}

/* ---------- Suites ---------- */

function buildRuns(black, S) {
  const cells = []; // {r, c, h, v}
  const index = Array.from({ length: S }, () => Array(S).fill(-1));
  for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) if (!black[r][c]) { index[r][c] = cells.length; cells.push({ r, c, h: -1, v: -1 }); }
  const runs = []; // {cells:[idx], dir, r, c (case indice), len}
  for (let r = 0; r < S; r++)
    for (let c = 0; c < S; c++) {
      if (!black[r][c]) continue;
      for (const [dir, dr, dc] of [["right", 0, 1], ["down", 1, 0]]) {
        const list = [];
        let rr = r + dr, cc = c + dc;
        while (black[rr]?.[cc] === false) { list.push(index[rr][cc]); rr += dr; cc += dc; }
        if (list.length) {
          const id = runs.length;
          runs.push({ cells: list, dir, r, c, len: list.length, sum: 0 });
          list.forEach((i) => (dir === "right" ? (cells[i].h = id) : (cells[i].v = id)));
        }
      }
    }
  return { cells, runs, index };
}

function fill(cells, runs, deadline) {
  const val = new Array(cells.length).fill(0);
  const used = runs.map(() => 0);
  let nodes = 0;
  const rec = () => {
    if (++nodes > 50000 || now() > deadline) return false;
    let best = -1, bestMask = 0, bestN = 10;
    for (let i = 0; i < cells.length; i++) {
      if (val[i]) continue;
      const m = ~(used[cells[i].h] | used[cells[i].v]) & 0x3fe;
      const n = popcount(m);
      if (n < bestN) { best = i; bestMask = m; bestN = n; if (n === 0) return false; }
    }
    if (best < 0) return true;
    const digits = [];
    for (let d = 1; d <= 9; d++) if (bestMask & (1 << d)) digits.push(d);
    // Les chiffres extrêmes (1, 2, 8, 9) donnent des sommes plus parlantes : on les essaie plus souvent d'abord.
    const order = shuffle(digits).sort((a, b) => (EXT[b] - EXT[a]) * (chance(0.6) ? 1 : 0));
    for (const d of order) {
      const { h, v } = cells[best];
      val[best] = d; used[h] |= 1 << d; used[v] |= 1 << d;
      if (rec()) return true;
      val[best] = 0; used[h] &= ~(1 << d); used[v] &= ~(1 << d);
    }
    return false;
  };
  return rec() ? val : null;
}

/**
 * Cherche jusqu'à `limit` solutions à partir des seules sommes et des chiffres déjà donnés.
 * @returns {{count:number, solutions:number[][], aborted:boolean}}
 */
export function findSolutions(cells, runs, given = null, limit = 2, nodeLimit = 200000) {
  const val = given ? given.slice() : new Array(cells.length).fill(0);
  const used = runs.map(() => 0);
  val.forEach((d, i) => { if (d) { used[cells[i].h] |= 1 << d; used[cells[i].v] |= 1 << d; } });
  const solutions = [];
  let nodes = 0, aborted = false;
  const runDom = (r) => {
    const u = used[r];
    let acc = 0;
    for (const m of COMBOS[runs[r].len][runs[r].sum]) if ((m & u) === u) acc |= m;
    return acc & ~u;
  };
  const rec = () => {
    if (++nodes > nodeLimit) { aborted = true; return true; }
    let best = -1, bestMask = 0, bestN = 10;
    for (let i = 0; i < cells.length; i++) {
      if (val[i]) continue;
      const m = runDom(cells[i].h) & runDom(cells[i].v);
      const n = popcount(m);
      if (n < bestN) { best = i; bestMask = m; bestN = n; if (n <= 1) break; }
    }
    if (best < 0) { solutions.push(val.slice()); return solutions.length >= limit; }
    if (bestN === 0) return false;
    for (let d = 1; d <= 9; d++) {
      if (!(bestMask & (1 << d))) continue;
      const { h, v } = cells[best];
      val[best] = d; used[h] |= 1 << d; used[v] |= 1 << d;
      if (rec()) return true;
      val[best] = 0; used[h] &= ~(1 << d); used[v] &= ~(1 << d);
    }
    return false;
  };
  rec();
  return { count: solutions.length, solutions, aborted };
}

export function generate(level = "moyen") {
  const lv = LEVELS.find((l) => l.id === level) || LEVELS[1];
  const S = lv.size;
  let best = null;
  const deadline = now() + lv.budget;
  for (let attempt = 0; attempt < 400 && (!best || now() < deadline); attempt++) {
    const black = makePattern(S, lv.density, lv.minWhite);
    if (!black) continue;
    const { cells, runs } = buildRuns(black, S);
    const val = fill(cells, runs, now() + 1500);
    if (!val) continue;
    runs.forEach((run) => (run.sum = run.cells.reduce((s, i) => s + val[i], 0)));

    // Tant qu'il existe une autre solution, on donne un chiffre là où elle diffère.
    const given = new Array(cells.length).fill(0);
    let unique = false;
    for (let guard = 0; guard < cells.length; guard++) {
      const res = findSolutions(cells, runs, given, 2);
      if (!res.aborted && res.count === 1) { unique = true; break; }
      const other = res.solutions.find((sol) => sol.some((d, i) => d !== val[i]));
      const diff = other
        ? shuffle(cells.map((_, i) => i).filter((i) => other[i] !== val[i]))
        : shuffle(cells.map((_, i) => i).filter((i) => !given[i]));
      if (!diff.length) break;
      given[diff[0]] = val[diff[0]];
    }
    if (!unique) continue;
    const nGiven = given.filter(Boolean).length;
    if (!best || nGiven < best.nGiven) best = { nGiven, puzzle: pack(S, black, cells, runs, val, given) };
    if (nGiven <= lv.maxGiven) break;
  }
  return best.puzzle;
}

function pack(S, black, cells, runs, val, given) {
  const grid = Array.from({ length: S }, (_, r) =>
    Array.from({ length: S }, (_, c) => (black[r][c] ? { t: "clue" } : { t: "cell" }))
  );
  runs.forEach((run) => (grid[run.r][run.c][run.dir] = run.sum));
  const solution = Array.from({ length: S }, () => Array(S).fill(0));
  cells.forEach((cell, i) => {
    solution[cell.r][cell.c] = val[i];
    if (given[i]) grid[cell.r][cell.c].given = val[i];
  });
  return {
    game: "kakuro",
    size: S,
    grid,
    solution,
    runs: runs.map((r) => ({ dir: r.dir, sum: r.sum, cells: r.cells.map((i) => [cells[i].r, cells[i].c]) })),
  };
}

/**
 * Vérifie une saisie selon les règles.
 * @returns {{errors:Set<string>, complete:boolean, solved:boolean}}  clés "r,c"
 */
export function check(puzzle, values) {
  const errors = new Set();
  let complete = true, solved = true;
  for (const run of puzzle.runs) {
    const ds = run.cells.map(([r, c]) => values[r][c] || 0);
    const seen = new Map();
    ds.forEach((d, k) => {
      if (!d) return;
      if (seen.has(d)) {
        errors.add(run.cells[k].join());
        errors.add(run.cells[seen.get(d)].join());
      } else seen.set(d, k);
    });
    const full = ds.every(Boolean);
    const sum = ds.reduce((a, b) => a + b, 0);
    if (!full) { complete = false; solved = false; if (sum >= run.sum) run.cells.forEach((rc, k) => ds[k] && errors.add(rc.join())); }
    else if (sum !== run.sum) { solved = false; run.cells.forEach((rc) => errors.add(rc.join())); }
  }
  if (errors.size) solved = false;
  return { errors, complete, solved };
}
