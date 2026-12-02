/**
 * GameHub — Logigramme (problème de logique à grille).
 *
 * 1. Une solution est tirée : chaque personne reçoit une valeur de chaque catégorie.
 * 2. Des indices vrais sont tirés au hasard (même personne, pas la même, plus jeune que, l'un ou l'autre).
 * 3. On ajoute des indices jusqu'à ce que le solveur trouve UNE seule solution,
 *    puis (sauf en Facile) on retire tous ceux qui ne servent à rien.
 */
import { shuffle, pick, randInt, chance } from "../random-core.js";

export const LEVELS = [
  { id: "facile", label: "Facile", n: 3, k: 3, minimize: false, mix: { same: 5, diff: 2, order: 1, either: 0 } },
  { id: "moyen", label: "Moyen", n: 4, k: 3, minimize: true, mix: { same: 3, diff: 3, order: 2, either: 1 } },
  { id: "difficile", label: "Difficile", n: 4, k: 4, minimize: true, mix: { same: 2, diff: 4, order: 2, either: 2 } },
  { id: "expert", label: "Expert", n: 5, k: 4, minimize: true, mix: { same: 1, diff: 4, order: 3, either: 3 } },
];

const PRENOMS = ["Alice", "Bruno", "Chloé", "David", "Emma", "Farid", "Gaëlle", "Hugo", "Inès", "Julien", "Léa", "Malik", "Nora", "Paul", "Rose", "Théo"];

/* Chaque valeur : [libellé, « a / fait … », « n'a pas / ne fait pas … »] */
const CATEGORIES = [
  {
    id: "animal", label: "Animal",
    values: [
      ["chat", "a un chat", "n’a pas de chat"],
      ["chien", "a un chien", "n’a pas de chien"],
      ["lapin", "a un lapin", "n’a pas de lapin"],
      ["perroquet", "a un perroquet", "n’a pas de perroquet"],
      ["poisson rouge", "a un poisson rouge", "n’a pas de poisson rouge"],
      ["hamster", "a un hamster", "n’a pas de hamster"],
      ["tortue", "a une tortue", "n’a pas de tortue"],
    ],
  },
  {
    id: "boisson", label: "Boisson",
    values: [
      ["café", "boit du café", "ne boit pas de café"],
      ["thé", "boit du thé", "ne boit pas de thé"],
      ["chocolat", "boit du chocolat", "ne boit pas de chocolat"],
      ["jus d’orange", "boit du jus d’orange", "ne boit pas de jus d’orange"],
      ["limonade", "boit de la limonade", "ne boit pas de limonade"],
      ["tisane", "boit de la tisane", "ne boit pas de tisane"],
    ],
  },
  {
    id: "ville", label: "Ville",
    values: ["Lyon", "Nantes", "Lille", "Brest", "Nice", "Dijon", "Rennes", "Metz"].map((v) => [v, `habite à ${v}`, `n’habite pas à ${v}`]),
  },
  {
    id: "sport", label: "Sport",
    values: [
      ["tennis", "fait du tennis", "ne fait pas de tennis"],
      ["judo", "fait du judo", "ne fait pas de judo"],
      ["natation", "fait de la natation", "ne fait pas de natation"],
      ["vélo", "fait du vélo", "ne fait pas de vélo"],
      ["escalade", "fait de l’escalade", "ne fait pas d’escalade"],
      ["danse", "fait de la danse", "ne fait pas de danse"],
      ["rugby", "fait du rugby", "ne fait pas de rugby"],
    ],
  },
  {
    id: "metier", label: "Métier",
    values: ["pilote", "médecin", "architecte", "journaliste", "dentiste", "photographe", "libraire"].map((v) => [v, `est ${v}`, `n’est pas ${v}`]),
  },
  {
    id: "couleur", label: "Couleur",
    values: ["rouge", "bleu", "vert", "jaune", "violet", "orange"].map((v) => {
      const art = v === "orange" ? "l’" : "le ";
      return [v, `préfère ${art}${v}`, `ne préfère pas ${art}${v}`];
    }),
  },
  {
    id: "dessert", label: "Dessert",
    values: [
      ["tarte", "a choisi la tarte", "n’a pas choisi la tarte"],
      ["crêpe", "a choisi la crêpe", "n’a pas choisi la crêpe"],
      ["glace", "a choisi la glace", "n’a pas choisi la glace"],
      ["mousse", "a choisi la mousse", "n’a pas choisi la mousse"],
      ["flan", "a choisi le flan", "n’a pas choisi le flan"],
      ["éclair", "a choisi l’éclair", "n’a pas choisi l’éclair"],
    ],
  },
];

function ageCategory(n) {
  const start = pick([20, 25, 30]);
  const step = pick([2, 5]);
  const values = Array.from({ length: n }, (_, i) => {
    const a = start + i * step;
    return [`${a} ans`, `a ${a} ans`, `n’a pas ${a} ans`];
  });
  return { id: "age", label: "Âge", numeric: true, step, values };
}

/* ---------- Texte des indices ---------- */

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const elide = (word, next) => (/^[aeiouyhéèêàâîôû]/i.test(next) ? word.slice(0, -1) + "’" : word + " ");

function subject(cats, ref) {
  if (ref.c === 0) return cats[0].values[ref.v][0];
  const [label, pos] = cats[ref.c].values[ref.v];
  if (cats[ref.c].numeric) return `la personne de ${label}`;
  return `la personne qui ${pos}`;
}
const pos = (cats, ref) => cats[ref.c].values[ref.v][1];
const neg = (cats, ref) => cats[ref.c].values[ref.v][2];

function clueText(cats, cl) {
  const A = subject(cats, cl.a);
  switch (cl.type) {
    case "same": return cap(`${A} ${pos(cats, cl.b)}.`);
    case "diff": return cap(`${A} ${neg(cats, cl.b)}.`);
    case "either": return cap(`${A} ${pos(cats, cl.b)} ou ${pos(cats, cl.c2)}.`);
    case "order": {
      const B = subject(cats, cl.b);
      const age = cats[cl.n];
      if (cl.exact) return cap(`${A} a ${age.step} ans de moins ${elide("que", B)}${B}.`);
      return cap(`${A} est plus jeune ${elide("que", B)}${B}.`);
    }
  }
  return "";
}

/* ---------- Solveur ---------- */

/** Faux seulement si l'indice est CERTAINEMENT violé par l'affectation partielle. */
function holds(cl, x, inv) {
  const item = (r) => (r.c === 0 ? r.v : inv[r.c][r.v]);
  const valOf = (c, i) => (c === 0 ? i : x[c][i]);
  const ia = item(cl.a);
  switch (cl.type) {
    case "same": {
      const ib = item(cl.b);
      if (ia >= 0 && ib >= 0) return ia === ib;
      if (ia >= 0) { const v = valOf(cl.b.c, ia); if (v >= 0 && v !== cl.b.v) return false; }
      if (ib >= 0) { const v = valOf(cl.a.c, ib); if (v >= 0 && v !== cl.a.v) return false; }
      return true;
    }
    case "diff": {
      const ib = item(cl.b);
      return !(ia >= 0 && ib >= 0 && ia === ib);
    }
    case "either": {
      if (ia < 0) return true;
      const vb = valOf(cl.b.c, ia), vc = valOf(cl.c2.c, ia);
      if (vb === cl.b.v || vc === cl.c2.v) return true;
      return !(vb >= 0 && vc >= 0);
    }
    case "order": {
      const ib = item(cl.b);
      if (ia < 0 || ib < 0) return true;
      if (ia === ib) return false;
      const na = valOf(cl.n, ia), nb = valOf(cl.n, ib);
      if (na < 0 || nb < 0) return true;
      return cl.exact ? nb === na + 1 : na < nb;
    }
  }
  return true;
}

export function countSolutions(n, k, clues, limit = 2) {
  const x = Array.from({ length: k }, () => new Int8Array(n).fill(-1));
  const inv = Array.from({ length: k }, () => new Int8Array(n).fill(-1));
  const total = (k - 1) * n;
  let count = 0, first = null;
  const rec = (s) => {
    if (s === total) {
      count++;
      first ??= x.map((row) => [...row]);
      return count >= limit;
    }
    const c = 1 + Math.floor(s / n), i = s % n;
    for (let v = 0; v < n; v++) {
      if (inv[c][v] >= 0) continue;
      x[c][i] = v; inv[c][v] = i;
      if (clues.every((cl) => holds(cl, x, inv)) && rec(s + 1)) return true;
      x[c][i] = -1; inv[c][v] = -1;
    }
    return false;
  };
  rec(0);
  return { count, first };
}

/* ---------- Génération ---------- */

function candidate(type, sol, cats, n, k, numIdx) {
  const ref = (c, i) => ({ c, v: c === 0 ? i : sol[c][i] });
  const nonNum = [...Array(k).keys()].filter((c) => c !== numIdx);
  // Le prénom, s'il apparaît, est toujours le sujet : « Emma boit du thé » plutôt que « … est Emma ».
  const twoCats = (pool) => { const [a, b] = shuffle(pool); return b === 0 ? [b, a] : [a, b]; };
  if (type === "same") {
    const i = randInt(n);
    const [a, b] = twoCats([...Array(k).keys()]);
    return { type, a: ref(a, i), b: ref(b, i) };
  }
  if (type === "diff") {
    const i = randInt(n);
    let j = randInt(n - 1); if (j >= i) j++;
    const [a, b] = twoCats([...Array(k).keys()]);
    return { type, a: ref(a, i), b: ref(b, j) };
  }
  if (type === "either") {
    const i = randInt(n);
    let j = randInt(n - 1); if (j >= i) j++;
    const a = pick([...Array(k).keys()]);
    const others = [...Array(k).keys()].filter((c) => c !== a && c !== 0);
    if (!others.length) return null;
    const cb = pick(others), cc = pick(others);
    let b = ref(cb, i), c2 = ref(cc, j);
    if (cb === cc && b.v === c2.v) return null;
    if (chance(0.5)) [b, c2] = [c2, b];
    return { type, a: ref(a, i), b, c2 };
  }
  if (type === "order") {
    if (numIdx < 0) return null;
    let i = randInt(n), j = randInt(n);
    if (i === j) return null;
    if (sol[numIdx][i] > sol[numIdx][j]) [i, j] = [j, i];
    const exact = sol[numIdx][j] === sol[numIdx][i] + 1 && chance(0.5);
    const ca = pick(nonNum), cb = pick(nonNum);
    return { type, a: ref(ca, i), b: ref(cb, j), n: numIdx, exact };
  }
  return null;
}

const keyOf = (cl) => {
  if (cl.type === "same") {
    const [x, y] = [cl.a, cl.b].map((r) => `${r.c}.${r.v}`).sort();
    return `same:${x}:${y}`;
  }
  return JSON.stringify(cl);
};

export function generate(level = "moyen") {
  const lv = LEVELS.find((l) => l.id === level) || LEVELS[1];
  const { n, k } = lv;

  for (let attempt = 0; attempt < 30; attempt++) {
    // Catégories : prénoms + (k-1) catégories, dont souvent l'âge
    const withAge = chance(lv.mix.order ? 0.8 : 0);
    const picked = shuffle(CATEGORIES).slice(0, withAge ? k - 2 : k - 1);
    const cats = [
      { id: "prenom", label: "Prénom", values: shuffle(PRENOMS).slice(0, n).sort((a, b) => a.localeCompare(b, "fr")).map((p) => [p, `est ${p}`, `n’est pas ${p}`]) },
      ...picked.map((c) => ({ ...c, values: shuffle(c.values).slice(0, n).sort((a, b) => a[0].localeCompare(b[0], "fr")) })),
    ];
    if (withAge) cats.push(ageCategory(n));
    const numIdx = cats.findIndex((c) => c.numeric);

    // Solution : sol[c][personne] = indice de valeur
    const sol = cats.map((_, c) => (c === 0 ? [...Array(n).keys()] : shuffle([...Array(n).keys()])));

    // Réserve d'indices vrais
    const bag = [];
    for (const [t, w] of Object.entries(lv.mix)) for (let q = 0; q < w; q++) bag.push(t);
    const seen = new Set();
    const pool = [];
    for (let tries = 0; tries < 600 && pool.length < 120; tries++) {
      const cl = candidate(pick(bag), sol, cats, n, k, numIdx);
      if (!cl) continue;
      const key = keyOf(cl);
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push(cl);
    }

    let clues = [];
    let unique = false;
    for (const cl of pool) {
      clues.push(cl);
      if (countSolutions(n, k, clues).count === 1) { unique = true; break; }
    }
    if (!unique) continue;

    if (lv.minimize) {
      for (const cl of shuffle(clues)) {
        const rest = clues.filter((c) => c !== cl);
        if (countSolutions(n, k, rest).count === 1) clues = rest;
      }
    }

    clues = shuffle(clues);
    return {
      game: "logigramme",
      level: lv.id,
      n, k,
      categories: cats.map((c) => ({ id: c.id, label: c.label, values: c.values.map((v) => v[0]) })),
      clues: clues.map((cl) => clueText(cats, cl)),
      solution: sol,
    };
  }
  throw new Error("Génération du logigramme impossible");
}

/* ---------- Grille du joueur ---------- */

/** Paires de catégories affichées, dans l'ordre de la grille en escalier. */
export function layout(k) {
  const cols = [...Array(k - 1).keys()].map((i) => i + 1);           // 1, 2, …, k-1
  const rows = [0, ...[...Array(k - 2).keys()].map((i) => k - 1 - i)]; // 0, k-1, …, 2
  return { rows, cols, show: (ri, ci) => ri + ci < k - 1 };
}

export const markKey = (c1, v1, c2, v2) => (c1 < c2 ? `${c1}.${v1}|${c2}.${v2}` : `${c2}.${v2}|${c1}.${v1}`);

/** Vrai si (c1,v1) et (c2,v2) vont ensemble dans la solution. */
export function truth(puzzle, c1, v1, c2, v2) {
  const i = puzzle.solution[c1].indexOf(v1);
  return puzzle.solution[c2][i] === v2;
}

/** Erreurs (✓ faux ou ✗ faux) et état de résolution. marks : { clé: 1 (✗) | 2 (✓) } */
export function check(puzzle, marks) {
  const { k, n } = puzzle;
  const errors = new Set();
  let solved = true;
  for (let c1 = 0; c1 < k; c1++)
    for (let c2 = c1 + 1; c2 < k; c2++)
      for (let v1 = 0; v1 < n; v1++)
        for (let v2 = 0; v2 < n; v2++) {
          const key = markKey(c1, v1, c2, v2);
          const m = marks[key] || 0;
          const t = truth(puzzle, c1, v1, c2, v2);
          if ((m === 2 && !t) || (m === 1 && t)) errors.add(key);
          // Résolu dès que le tableau réponse (lignes des prénoms) est complet et sans erreur
          if (c1 === 0 && t && m !== 2) solved = false;
        }
  if (errors.size) solved = false;
  return { errors, solved };
}
