/**
 * GameHub — application : navigation, cadre commun des jeux (niveaux, chrono, vérifier, indice,
 * solution, export), scores, réglages.
 */
import * as sudoku from "./games/sudoku.js";
import * as kakuro from "./games/kakuro.js";
import * as logigramme from "./games/logigramme.js";
import * as motsFleches from "./games/mots-fleches.js";
import { SudokuBoard } from "./boards/sudoku-board.js";
import { KakuroBoard } from "./boards/kakuro-board.js";
import { LogigrammeBoard } from "./boards/logigramme-board.js";
import { MotsFlechesBoard } from "./boards/mots-fleches-board.js";
import { toSVG, toPNG, download, fileName, GAME_NAMES } from "./export.js";
import { feedback, confetti } from "./effects.js";
import { Store } from "./store.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const store = new Store();

const GAMES = {
  sudoku: { mod: sudoku, Board: SudokuBoard },
  kakuro: { mod: kakuro, Board: KakuroBoard },
  logigramme: { mod: logigramme, Board: LogigrammeBoard },
  "mots-fleches": { mod: motsFleches, Board: MotsFlechesBoard },
};
const VIEWS = [...Object.keys(GAMES), "scores"];
const ctrls = {}; // contrôleurs des jeux déjà ouverts
let current = "sudoku";

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const levelLabel = (game, level) => GAMES[game].mod.LEVELS.find((l) => l.id === level)?.label || level;

function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mm = String(m).padStart(2, "0"), ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/* ==========================================================================
   Message éphémère
   ========================================================================== */

let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

/* ==========================================================================
   Génération (dans un worker si possible, sinon ici)
   ========================================================================== */

let worker = null;
let seq = 0;
const pending = new Map();

function getWorker() {
  if (worker === false) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const p = pending.get(data.id);
      if (!p) return;
      pending.delete(data.id);
      data.error ? p.reject(new Error(data.error)) : p.resolve(data.puzzle);
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      worker = false;
      for (const p of pending.values()) p.reject(new Error("worker"));
      pending.clear();
    };
  } catch {
    worker = false;
  }
  return worker || null;
}

async function generatePuzzle(game, level) {
  const w = getWorker();
  if (w) {
    try {
      return await new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        w.postMessage({ id, game, level });
      });
    } catch (err) {
      if (err.message !== "worker") throw err;
    }
  }
  await new Promise((r) => setTimeout(r, 30)); // laisse l'écran de chargement s'afficher
  return { ...GAMES[game].mod.generate(level), game, level };
}

/* ==========================================================================
   Cadre d'un jeu
   ========================================================================== */

function setupGame(id) {
  const view = $(`#view-${id}`);
  const slot = $("[data-game-slot]", view);
  slot.replaceChildren($("#gameTpl").content.cloneNode(true));
  const q = (s) => $(`[data-${s}]`, slot);
  const els = {
    levels: q("levels"), timer: q("timer"), status: q("status"), newBtn: q("new"),
    win: q("win"), winTitle: q("win-title"), winText: q("win-text"),
    board: q("board"), loading: q("loading"), pad: q("pad"),
    check: q("check"), hint: q("hint"), solve: q("solve"), exp: q("export"),
  };

  const c = { id, els, record: null, busy: false };
  c.board = new GAMES[id].Board(els.board, els.pad, {
    prefs: () => store.prefs(),
    onChange: (soft) => onChange(c, soft),
  });
  ctrls[id] = c;

  // Niveaux
  const lvl = store.prefs().levels[id];
  els.levels.replaceChildren(
    ...GAMES[id].mod.LEVELS.map((l) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.level = l.id;
      b.textContent = l.label;
      b.setAttribute("aria-pressed", String(l.id === lvl));
      b.addEventListener("click", () => {
        if (!c.busy && c.record?.level === l.id && !c.record?.done && !inProgress(c)) return;
        if (!c.busy && inProgress(c) && !confirm("Abandonner la grille en cours pour une nouvelle ?")) return;
        store.setPrefs({ levels: { ...store.prefs().levels, [id]: l.id } });
        $$(".chip", els.levels).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        if (c.busy) c.queued = true; // une grille se prépare déjà : on enchaîne avec le bon niveau
        else newGame(c);
      });
      return b;
    })
  );

  els.newBtn.addEventListener("click", () => {
    if (c.busy) return;
    if (inProgress(c) && !confirm("Abandonner la grille en cours pour une nouvelle ?")) return;
    newGame(c);
  });
  els.check.addEventListener("click", () => doCheck(c));
  els.hint.addEventListener("click", () => doHint(c));
  els.solve.addEventListener("click", () => doSolve(c));
  els.exp.addEventListener("click", () => openExport(c));

  const saved = store.getGame(id);
  if (saved?.puzzle) {
    try {
      c.record = saved;
      c.board.load(saved.puzzle, saved.progress);
      c.board.done = !!saved.done;
      $$(".chip", els.levels).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.level === saved.level)));
      refresh(c);
      if (saved.done) showWin(c, false);
      return c;
    } catch (err) {
      console.warn("Partie illisible, nouvelle grille.", err);
    }
  }
  newGame(c);
  return c;
}

const inProgress = (c) => !!c.record && !c.record.done && c.record.elapsed > 3000;

async function newGame(c) {
  const level = store.prefs().levels[c.id];
  c.busy = true;
  c.els.loading.hidden = false;
  c.els.win.hidden = true;
  setStatus(c, "");
  setActionsDisabled(c, true);
  try {
    const puzzle = await generatePuzzle(c.id, level);
    c.record = { puzzle, level, progress: null, elapsed: 0, hints: 0, checks: 0, done: false, revealed: false, startedAt: Date.now() };
    c.board.done = false;
    c.board.load(puzzle, null);
    c.record.progress = c.board.progress();
    save(c);
  } catch (err) {
    console.error(err);
    toast("La grille n’a pas pu être préparée, réessaie.");
  } finally {
    c.busy = false;
    c.els.loading.hidden = true;
    setActionsDisabled(c, false);
    refresh(c);
  }
  if (c.queued) {
    c.queued = false;
    if (c.record?.level !== store.prefs().levels[c.id]) newGame(c);
  }
}

function setActionsDisabled(c, on) {
  [c.els.check, c.els.hint, c.els.solve, c.els.exp, c.els.newBtn].forEach((b) => (b.disabled = on));
}

function refresh(c) {
  const r = c.record;
  c.els.timer.textContent = fmtTime(r?.elapsed || 0);
  const done = !!r?.done;
  c.els.check.disabled = done || c.busy;
  c.els.hint.disabled = done || c.busy;
  c.els.solve.disabled = done || c.busy;
  c.els.board.closest(".board-wrap").classList.toggle("is-done", done);
}

function setStatus(c, text, tone = "") {
  c.els.status.textContent = text;
  c.els.status.className = `status ${tone}`;
}

function save(c) {
  if (!c.record) return;
  c.record.progress = c.board.progress();
  store.saveGame(c.id, c.record);
}

function onChange(c, soft = false) {
  if (!c.record || c.record.done) return;
  save(c);
  setStatus(c, "");
  feedback(store.prefs().sound, "tap");
  if (!soft && c.board.isSolved()) win(c);
}

function win(c) {
  const r = c.record;
  r.done = true;
  c.board.done = true;
  save(c);
  if (!r.revealed) store.addScore({ game: c.id, level: r.level, time: r.elapsed, hints: r.hints, checks: r.checks });
  showWin(c, true);
  refresh(c);
}

function showWin(c, celebrate) {
  const r = c.record;
  c.els.win.hidden = false;
  c.els.win.classList.toggle("revealed", !!r.revealed);
  if (r.revealed) {
    c.els.winTitle.textContent = "Solution affichée";
    c.els.winText.textContent = "Cette grille ne compte pas dans les scores. Une autre ?";
  } else {
    c.els.winTitle.textContent = "Bravo !";
    c.els.winText.textContent = `Grille résolue en ${fmtTime(r.elapsed)} (niveau ${levelLabel(c.id, r.level).toLowerCase()})` +
      (r.hints ? `, avec ${plural(r.hints, "indice", "indices")}.` : ", sans indice.");
  }
  if (celebrate && !r.revealed) {
    feedback(store.prefs().sound, "win");
    const css = getComputedStyle(document.documentElement);
    confetti($("#confetti"), ["--c-sudoku", "--c-kakuro", "--c-logi", "--c-mots"].map((v) => css.getPropertyValue(v).trim()));
  }
}

function doCheck(c) {
  if (!c.record || c.record.done) return;
  c.record.checks++;
  const { errors, empty } = c.board.check();
  save(c);
  if (errors) {
    setStatus(c, `${plural(errors, "erreur", "erreurs")} en rouge`, "bad");
    feedback(store.prefs().sound, "error");
  } else if (empty) {
    setStatus(c, `Aucune erreur. Encore ${plural(empty, "case", "cases")} à remplir`, "good");
    feedback(store.prefs().sound, "ok");
  } else if (c.board.isSolved()) {
    win(c);
  } else {
    setStatus(c, "Tout est juste, mais la grille n’est pas complète", "good");
  }
}

function doHint(c) {
  if (!c.record || c.record.done) return;
  if (!c.board.hint()) return toast("Rien à corriger ici");
  c.record.hints++;
  save(c);
  setStatus(c, `Indice n° ${c.record.hints}`, "");
  if (c.board.isSolved()) win(c);
}

function doSolve(c) {
  if (!c.record || c.record.done) return;
  if (!confirm("Afficher la solution ? La grille ne comptera pas dans les scores.")) return;
  c.board.reveal();
  c.record.revealed = true;
  c.record.done = true;
  c.board.done = true;
  save(c);
  setStatus(c, "");
  showWin(c, false);
  refresh(c);
}

/* Chrono : avance seulement quand le jeu est à l'écran et la grille pas finie */
setInterval(() => {
  const c = ctrls[current];
  if (!c?.record || c.record.done || c.busy || document.hidden) return;
  if ($("dialog[open]")) return;
  c.record.elapsed += 1000;
  c.els.timer.textContent = fmtTime(c.record.elapsed);
  if ((c.record.elapsed / 1000) % 5 === 0) store.saveGame(c.id, c.record);
}, 1000);

/* Clavier physique */
document.addEventListener("keydown", (e) => {
  if ($("dialog[open]")) return;
  if (e.target.closest("input, textarea, select")) return;
  const c = ctrls[current];
  if (!c?.record || c.busy) return;
  if (c.board.key(e)) e.preventDefault();
});

/* ==========================================================================
   Export SVG / PNG
   ========================================================================== */

const expDialog = $("#exportDialog");
let expCtrl = null;

function currentSVG() {
  const c = expCtrl;
  const mode = store.prefs().exportMode;
  return toSVG(c.record.puzzle, c.board.progress(), mode, {
    levelLabel: levelLabel(c.id, c.record.level),
    logigramme: { layout: logigramme.layout, markKey: logigramme.markKey, truth: logigramme.truth },
  });
}

function renderExportPreview() {
  const mode = store.prefs().exportMode;
  $$("#expContent .chip").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.exp === mode)));
  $("#expPreview").innerHTML = currentSVG().svg; // SVG produit par export.js, textes échappés
}

function openExport(c) {
  if (!c.record) return;
  expCtrl = c;
  $("#expTitle").textContent = `Récupérer la grille de ${GAME_NAMES[c.id].toLowerCase()}`;
  renderExportPreview();
  expDialog.showModal();
}

$$("#expContent .chip").forEach((b) =>
  b.addEventListener("click", () => {
    store.setPrefs({ exportMode: b.dataset.exp });
    renderExportPreview();
  })
);
$("#expSvg").addEventListener("click", () => {
  const out = currentSVG();
  download(new Blob([out.svg], { type: "image/svg+xml" }), fileName(expCtrl.record.puzzle, store.prefs().exportMode, "svg"));
  toast("SVG téléchargé");
});
$("#expPng").addEventListener("click", async () => {
  try {
    const blob = await toPNG(currentSVG());
    download(blob, fileName(expCtrl.record.puzzle, store.prefs().exportMode, "png"));
    toast("PNG téléchargé");
  } catch {
    toast("PNG impossible sur ce navigateur, essaie le SVG");
  }
});
expDialog.addEventListener("click", (e) => {
  if (e.target === expDialog || e.target.closest("[data-close]")) expDialog.close();
});

/* ==========================================================================
   Navigation par ancre (#sudoku, #kakuro, #logigramme, #mots-fleches, #scores)
   ========================================================================== */

function route() {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "sudoku";
  current = name;
  $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${name}`));
  $$(".tabs a").forEach((a) => {
    if (a.getAttribute("href") === `#${name}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (name === "scores") renderScores();
  else if (!ctrls[name]) setupGame(name);
  window.scrollTo({ top: 0 });
}
window.addEventListener("hashchange", route);

/* ==========================================================================
   Scores
   ========================================================================== */

let scoreFilter = "";
const ICON = { sudoku: "i-sudoku", kakuro: "i-kakuro", logigramme: "i-logi", "mots-fleches": "i-mots" };
const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

function renderScores() {
  $("#scoresLede").textContent = store.prefs().keepScores
    ? "Tes grilles terminées et tes meilleurs temps (sans indice)."
    : "Les scores sont désactivés dans les réglages : les nouvelles grilles ne sont pas gardées.";

  // Meilleurs temps
  const best = store.bestTimes();
  const table = document.createElement("table");
  table.innerHTML = Object.entries(GAMES).map(([id, g]) =>
    `<tr><th style="--g:var(--c-${id === "logigramme" ? "logi" : id === "mots-fleches" ? "mots" : id})">${GAME_NAMES[id]}</th>${g.mod.LEVELS.map((l) => {
      const b = best[`${id}:${l.id}`];
      return `<td><small>${l.label}</small><b>${b ? fmtTime(b.time) : "—"}</b></td>`;
    }).join("")}</tr>`
  ).join("");
  $("#bestTable").replaceChildren(table);

  // Liste
  const list = $("#scoreList");
  const scores = store.getScores({ game: scoreFilter || null });
  $("#scoresClear").hidden = !store.getScores().length;
  if (!scores.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "Aucune grille terminée pour l’instant. Termine une grille, elle apparaîtra ici.";
    list.replaceChildren(li);
    return;
  }
  list.replaceChildren(
    ...scores.map((s) => {
      const li = document.createElement("li");
      const ico = document.createElement("span");
      ico.className = "ico";
      ico.dataset.game = s.game;
      ico.innerHTML = `<svg aria-hidden="true"><use href="#${ICON[s.game]}"/></svg>`;
      const body = document.createElement("div");
      const what = document.createElement("div");
      what.className = "what";
      what.textContent = `${GAME_NAMES[s.game]} · ${levelLabel(s.game, s.level)} · ${fmtTime(s.time)}`;
      const time = document.createElement("time");
      const when = new Date(s.createdAt);
      time.dateTime = when.toISOString();
      time.textContent = `${s.hints ? plural(s.hints, "indice", "indices") : "Sans indice"}, ${dateFmt.format(when)}`;
      body.append(what, time);
      li.append(ico, body);
      return li;
    })
  );
}

$$("#scoreFilters .chip").forEach((c) =>
  c.addEventListener("click", () => {
    scoreFilter = c.dataset.score;
    $$("#scoreFilters .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    renderScores();
  })
);

$("#scoresClear").addEventListener("click", () => {
  if (!confirm("Effacer tous les scores ?")) return;
  store.clearScores();
  renderScores();
  toast("Scores effacés");
});

/* ==========================================================================
   Réglages
   ========================================================================== */

const dialog = $("#settingsDialog");
const PREFS = { prefLive: "liveErrors", prefCross: "autoCross", prefCombos: "combos", prefScores: "keepScores", prefSound: "sound" };

$("#settingsBtn").addEventListener("click", () => {
  const p = store.prefs();
  for (const [elId, key] of Object.entries(PREFS)) $(`#${elId}`).checked = p[key];
  dialog.showModal();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
});
for (const [elId, key] of Object.entries(PREFS)) {
  $(`#${elId}`).addEventListener("change", (e) => {
    store.setPrefs({ [key]: e.target.checked });
    if (key === "sound") feedback(e.target.checked, "ok");
    Object.values(ctrls).forEach((c) => c.record && c.board.render());
  });
}

$("#wipeLocal").addEventListener("click", () => {
  if (!confirm("Effacer les parties en cours, les scores et les réglages gardés dans ce navigateur ?")) return;
  store.wipe();
  location.reload();
});

/* ==========================================================================
   Démarrage
   ========================================================================== */

route();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service worker", err));
}
