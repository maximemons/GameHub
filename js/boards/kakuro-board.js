/**
 * GameHub — plateau de Kakuro : cases indices, saisie, aide aux combinaisons, vérification.
 */
import { check as rulesCheck } from "../games/kakuro.js";

/* Ensembles de chiffres distincts de longueur L et de somme S, en texte (« 79 », « 689 »…). */
const COMBOS = {};
for (let m = 1; m < 512; m++) {
  const ds = [];
  for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) ds.push(d);
  const k = `${ds.length}:${ds.reduce((a, b) => a + b, 0)}`;
  (COMBOS[k] ||= []).push(ds.join(""));
}

export class KakuroBoard {
  constructor(boardEl, padEl, ctx) {
    this.el = boardEl;
    this.pad = padEl;
    this.ctx = ctx;
    this.checked = new Set();
  }

  load(puzzle, progress) {
    this.p = puzzle;
    const S = puzzle.size;
    this.values = progress?.values?.map((r) => r.slice()) ||
      puzzle.grid.map((row) => row.map((cell) => (cell.t === "cell" && cell.given) || 0));
    this.notes = progress?.notes?.map((r) => r.slice()) || puzzle.grid.map((row) => row.map(() => 0));
    this.notesMode = false;
    this.locked = new Set(progress?.locked || []);
    puzzle.grid.forEach((row, r) => row.forEach((cell, c) => cell.given && this.locked.add(`${r},${c}`)));
    // Suites par case
    this.runOf = {};
    puzzle.runs.forEach((run, id) => run.cells.forEach(([r, c]) => ((this.runOf[`${r},${c}`] ||= {})[run.dir] = id)));
    this.sel = null;
    for (let r = 0; r < S && !this.sel; r++) for (let c = 0; c < S; c++) if (puzzle.grid[r][c].t === "cell" && !this.locked.has(`${r},${c}`)) { this.sel = [r, c]; break; }
    this.checked.clear();
    this.build();
    this.render();
  }

  progress() {
    return { values: this.values, notes: this.notes, locked: [...this.locked] };
  }

  build() {
    const S = this.p.size;
    this.el.className = "board kakuro";
    this.el.style.setProperty("--n", S);
    this.el.setAttribute("role", "grid");
    this.el.setAttribute("aria-label", "Grille de kakuro");
    this.cells = {};
    const nodes = [];
    this.p.grid.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (cell.t === "clue") {
          const d = document.createElement("div");
          d.className = "kclue";
          if (cell.down || cell.right) {
            d.classList.add("has");
            d.innerHTML = `<span class="d">${cell.down || ""}</span><span class="r">${cell.right || ""}</span>`;
            d.setAttribute("aria-label", [cell.right && `somme à droite ${cell.right}`, cell.down && `somme en dessous ${cell.down}`].filter(Boolean).join(", "));
          }
          nodes.push(d);
        } else {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "cell";
          b.addEventListener("click", () => { this.sel = [r, c]; this.render(); });
          this.cells[`${r},${c}`] = b;
          nodes.push(b);
        }
      })
    );
    this.el.replaceChildren(...nodes);

    this.help = document.createElement("p");
    this.help.className = "combo-help";
    const digits = Array.from({ length: 9 }, (_, k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "key";
      b.innerHTML = `<b>${k + 1}</b>`;
      b.addEventListener("click", () => this.input(k + 1));
      return b;
    });
    const notes = document.createElement("button");
    notes.type = "button";
    notes.className = "key wide";
    notes.textContent = "✎ Notes";
    notes.title = "Noter des chiffres possibles (touche N)";
    notes.addEventListener("click", () => { this.notesMode = !this.notesMode; this.render(); });
    this.notesBtn = notes;
    const erase = document.createElement("button");
    erase.type = "button";
    erase.className = "key wide";
    erase.textContent = "Effacer";
    erase.addEventListener("click", () => this.input(0));
    this.pad.className = "pad pad-9";
    this.pad.replaceChildren(this.help, ...digits, notes, erase);
  }

  input(d) {
    if (!this.sel || this.done) return;
    const [r, c] = this.sel;
    const k = `${r},${c}`;
    if (this.locked.has(k)) return;
    this.checked.delete(k);
    // Mode notes : on coche / décoche un chiffre possible, sans avancer
    if (d && this.notesMode && !this.values[r][c]) {
      this.notes[r][c] ^= 1 << d;
      this.render();
      this.ctx.onChange();
      return;
    }
    if (!d && !this.values[r][c]) {
      this.notes[r][c] = 0;
      this.render();
      this.ctx.onChange();
      return;
    }
    this.values[r][c] = d && this.values[r][c] === d ? 0 : d;
    if (this.values[r][c]) {
      this.notes[r][c] = 0;
      // Le chiffre posé disparaît des notes de ses deux suites
      const runs = this.runOf[k] || {};
      for (const id of [runs.right, runs.down]) {
        if (id == null) continue;
        for (const [rr, cc] of this.p.runs[id].cells) this.notes[rr][cc] &= ~(1 << d);
      }
    }
    // Avance dans la suite horizontale après une saisie
    if (d) {
      const next = this.cells[`${r},${c + 1}`] ? [r, c + 1] : null;
      if (next && !this.values[next[0]][next[1]]) this.sel = next;
    }
    this.render();
    this.ctx.onChange();
  }

  key(e) {
    if (/^[1-9]$/.test(e.key)) { this.input(Number(e.key)); return true; }
    if (["Backspace", "Delete", "0"].includes(e.key)) { this.input(0); return true; }
    if (e.key === "n" || e.key === "N") { this.notesMode = !this.notesMode; this.render(); return true; }
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (mv && this.sel) {
      let [r, c] = this.sel;
      const S = this.p.size;
      for (let step = 0; step < S; step++) {
        r += mv[0]; c += mv[1];
        if (r < 0 || c < 0 || r >= S || c >= S) break;
        if (this.cells[`${r},${c}`]) { this.sel = [r, c]; break; }
      }
      this.render();
      this.cells[this.sel.join()].focus();
      return true;
    }
    return false;
  }

  render() {
    const live = this.ctx.prefs().liveErrors ? rulesCheck(this.p, this.values).errors : new Set();
    const selKey = this.sel?.join();
    const selRuns = selKey ? this.runOf[selKey] || {} : {};
    for (const [k, b] of Object.entries(this.cells)) {
      const [r, c] = k.split(",").map(Number);
      const v = this.values[r][c];
      const runs = this.runOf[k] || {};
      const n = this.notes[r][c];
      if (v) b.textContent = v;
      else if (n) b.innerHTML = `<span class="notes">${Array.from({ length: 9 }, (_, i) => `<i>${n & (1 << (i + 1)) ? i + 1 : ""}</i>`).join("")}</span>`;
      else b.textContent = "";
      b.classList.toggle("sel", k === selKey);
      b.classList.toggle("peer", k !== selKey && ((selRuns.right != null && runs.right === selRuns.right) || (selRuns.down != null && runs.down === selRuns.down)));
      b.classList.toggle("given", this.locked.has(k));
      b.classList.toggle("err", live.has(k) || this.checked.has(k));
      b.setAttribute("aria-label", `Case ligne ${r}, colonne ${c}${v ? `, ${v}` : ", vide"}`);
    }
    this.notesBtn.setAttribute("aria-pressed", String(this.notesMode));
    // Aide : combinaisons possibles pour les suites de la case choisie
    const showCombos = this.ctx.prefs().combos;
    this.help.hidden = !showCombos || !this.sel;
    if (showCombos && this.sel) {
      const parts = ["right", "down"].filter((d) => selRuns[d] != null).map((d) => {
        const run = this.p.runs[selRuns[d]];
        const list = COMBOS[`${run.cells.length}:${run.sum}`] || [];
        const shown = list.length > 6 ? `${list.slice(0, 6).join(" · ")} …` : list.join(" · ");
        return `<span><b>${d === "right" ? "→" : "↓"} ${run.sum}</b> en ${run.cells.length} : ${shown}</span>`;
      });
      this.help.innerHTML = parts.join("");
    }
  }

  isSolved() {
    return rulesCheck(this.p, this.values).solved;
  }

  check() {
    this.checked = new Set();
    let empty = 0;
    for (const k of Object.keys(this.cells)) {
      const [r, c] = k.split(",").map(Number);
      const v = this.values[r][c];
      if (!v) empty++;
      else if (v !== this.p.solution[r][c]) this.checked.add(k);
    }
    this.render();
    return { errors: this.checked.size, empty };
  }

  hint() {
    let target = this.sel && !this.locked.has(this.sel.join()) && this.values[this.sel[0]][this.sel[1]] !== this.p.solution[this.sel[0]][this.sel[1]] ? this.sel : null;
    if (!target) {
      const wrong = [], empty = [];
      for (const k of Object.keys(this.cells)) {
        if (this.locked.has(k)) continue;
        const [r, c] = k.split(",").map(Number);
        if (!this.values[r][c]) empty.push([r, c]);
        else if (this.values[r][c] !== this.p.solution[r][c]) wrong.push([r, c]);
      }
      const pool = wrong.length ? wrong : empty;
      if (!pool.length) return false;
      target = pool[0];
    }
    const [r, c] = target;
    this.values[r][c] = this.p.solution[r][c];
    this.notes[r][c] = 0;
    this.locked.add(`${r},${c}`);
    this.checked.delete(`${r},${c}`);
    this.sel = target;
    this.render();
    return true;
  }

  reveal() {
    this.values = this.p.solution.map((r) => r.slice());
    this.notes = this.notes.map((r) => r.map(() => 0));
    this.checked.clear();
    this.render();
  }
}
