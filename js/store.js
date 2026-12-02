/**
 * GameHub — stockage local.
 *
 * Tout reste dans le navigateur (localStorage) : parties en cours, scores, préférences.
 * Aucune donnée n'est envoyée à un serveur, aucune donnée personnelle n'est demandée.
 */

const LS = {
  games: "gh:games",
  scores: "gh:scores",
  prefs: "gh:prefs",
};
const MAX_SCORES = 200;

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn("Stockage local plein ou bloqué.", err);
  }
}
const newId = () =>
  crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);

export class Store {
  /* ---------- Parties en cours (une par jeu) ---------- */

  getGame(game) {
    return readJSON(LS.games, {})[game] || null;
  }
  saveGame(game, record) {
    const all = readJSON(LS.games, {});
    all[game] = record;
    writeJSON(LS.games, all);
  }

  /* ---------- Scores ---------- */

  addScore({ game, level, time, hints, checks }) {
    if (!this.prefs().keepScores) return;
    const scores = readJSON(LS.scores, []);
    scores.unshift({ id: newId(), game, level, time, hints, checks, createdAt: Date.now() });
    writeJSON(LS.scores, scores.slice(0, MAX_SCORES));
  }

  getScores({ game = null } = {}) {
    return readJSON(LS.scores, []).filter((s) => !game || s.game === game);
  }

  /** Meilleur temps sans indice, par jeu et par niveau. */
  bestTimes() {
    const best = {};
    for (const s of readJSON(LS.scores, [])) {
      if (s.hints) continue;
      const k = `${s.game}:${s.level}`;
      if (!best[k] || s.time < best[k].time) best[k] = s;
    }
    return best;
  }

  clearScores() {
    localStorage.removeItem(LS.scores);
  }

  /* ---------- Préférences ---------- */

  prefs() {
    const saved = readJSON(LS.prefs, {});
    return {
      keepScores: true,
      sound: false,
      liveErrors: false,
      autoCross: true,
      combos: true,
      exportMode: "blank",
      ...saved,
      levels: { sudoku: "moyen", kakuro: "facile", logigramme: "facile", "mots-fleches": "facile", ...(saved.levels || {}) },
    };
  }
  setPrefs(patch) {
    writeJSON(LS.prefs, { ...this.prefs(), ...patch });
  }

  /** Efface tout ce que l'appli a rangé dans ce navigateur. */
  wipe() {
    Object.values(LS).forEach((k) => localStorage.removeItem(k));
  }
}
