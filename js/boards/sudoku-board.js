/**
 * GameHub — plateau de Sudoku : affichage, saisie (tactile et clavier), notes, vérification.
 */
import { conflicts, peers } from "../games/sudoku.js";

export class SudokuBoard {
  constructor(boardEl, padEl, ctx) {
    this.el = boardEl;
    this.pad = padEl;
    this.ctx = ctx; // { onChange, prefs }
    this.sel = -1;
    this.notesMode = false;
    this.checked = new Set();
  }

  load(puzzle, progress) {
    this.p = puzzle;
    this.values = progress?.values?.slice() || puzzle.puzzle.slice();
    this.notes = progress?.notes?.slice() || new Array(81).fill(0);
    this.locked = new Set(progress?.locked || []);
    puzzle.puzzle.forEach((d, i) => d && this.locked.add(i));
    this.sel = this.values.findIndex((d) => !d);
    this.checked.clear();
    this.build();
    this.render();
  }

  progress() {
    return { values: this.values, notes: this.notes, locked: [...this.locked] };
  }

  build() {
    this.el.className = "board sudoku";
    this.el.setAttribute("role", "grid");
    this.el.setAttribute("aria-label", "Grille de sudoku");
    this.cells = Array.from({ length: 81 }, (_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cell";
      const r = (i / 9) | 0, c = i % 9;
      if (c % 3 === 2 && c < 8) b.classList.add("br");
      if (r % 3 === 2 && r < 8) b.classList.add("bb");
      b.addEventListener("click", () => { this.sel = i; this.render(); });
      return b;
    });
    this.el.replaceChildren(...this.cells);

    // Pavé : 1 à 9, notes, effacer
    const digits = Array.from({ length: 9 }, (_, k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "key";
      b.dataset.d = k + 1;
      b.innerHTML = `<b>${k + 1}</b><small></small>`;
      b.addEventListener("click", () => this.input(k + 1));
      return b;
    });
    const notes = document.createElement("button");
    notes.type = "button";
    notes.className = "key wide";
    notes.textContent = "✎ Notes";
    notes.title = "Noter des chiffres possibles (touche N)";
    notes.addEventListener("click", () => { this.notesMode = !this.notesMode; this.render(); });
    const erase = document.createElement("button");
    erase.type = "button";
    erase.className = "key wide";
    erase.textContent = "Effacer";
    erase.addEventListener("click", () => this.input(0));
    this.notesBtn = notes;
    this.digitKeys = digits;
    this.pad.className = "pad pad-9";
    this.pad.replaceChildren(...digits, notes, erase);
  }

  input(d) {
    const i = this.sel;
    if (i < 0 || this.locked.has(i) || this.done) return;
    this.checked.delete(i);
    if (d && this.notesMode && !this.values[i]) {
      this.notes[i] ^= 1 << d;
    } else if (d === 0) {
      if (this.values[i]) this.values[i] = 0;
      else this.notes[i] = 0;
    } else {
      this.values[i] = this.values[i] === d ? 0 : d;
      this.notes[i] = 0;
      // Le chiffre posé disparaît des notes voisines
      if (this.values[i]) for (let j = 0; j < 81; j++) if (j !== i && peers(i, j)) this.notes[j] &= ~(1 << d);
    }
    this.render();
    this.ctx.onChange();
  }

  key(e) {
    if (/^[1-9]$/.test(e.key)) { this.input(Number(e.key)); return true; }
    if (["Backspace", "Delete", "0"].includes(e.key)) { this.input(0); return true; }
    if (e.key === "n" || e.key === "N") { this.notesMode = !this.notesMode; this.render(); return true; }
    const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (mv) {
      const i = Math.max(0, this.sel);
      let n = i + mv;
      if (mv === -1 && i % 9 === 0) n = i + 8;
      if (mv === 1 && i % 9 === 8) n = i - 8;
      this.sel = (n + 81) % 81;
      this.render();
      this.cells[this.sel].focus();
      return true;
    }
    return false;
  }

  render() {
    const live = this.ctx.prefs().liveErrors ? conflicts(this.values) : new Set();
    const selVal = this.values[this.sel] || 0;
    this.cells.forEach((b, i) => {
      const v = this.values[i];
      b.classList.toggle("given", this.p.puzzle[i] > 0);
      b.classList.toggle("hinted", this.locked.has(i) && !this.p.puzzle[i]);
      b.classList.toggle("sel", i === this.sel);
      b.classList.toggle("peer", this.sel >= 0 && i !== this.sel && peers(i, this.sel));
      b.classList.toggle("same", !!v && v === selVal && i !== this.sel);
      b.classList.toggle("err", live.has(i) || this.checked.has(i));
      if (v) {
        b.textContent = v;
      } else if (this.notes[i]) {
        b.innerHTML = `<span class="notes">${Array.from({ length: 9 }, (_, k) => `<i>${this.notes[i] & (1 << (k + 1)) ? k + 1 : ""}</i>`).join("")}</span>`;
      } else b.textContent = "";
      const r = ((i / 9) | 0) + 1, c = (i % 9) + 1;
      b.setAttribute("aria-label", `Ligne ${r}, colonne ${c}${v ? `, ${v}` : ", vide"}`);
    });
    const counts = new Array(10).fill(0);
    this.values.forEach((d) => counts[d]++);
    this.digitKeys.forEach((k, idx) => {
      const left = 9 - counts[idx + 1];
      k.querySelector("small").textContent = left > 0 ? left : "";
      k.classList.toggle("spent", left <= 0);
    });
    this.notesBtn.setAttribute("aria-pressed", String(this.notesMode));
  }

  isSolved() {
    return this.values.every((d, i) => d === this.p.solution[i]);
  }

  /** Marque les chiffres faux. */
  check() {
    this.checked = new Set();
    let empty = 0;
    this.values.forEach((d, i) => {
      if (!d) empty++;
      else if (d !== this.p.solution[i]) this.checked.add(i);
    });
    this.render();
    return { errors: this.checked.size, empty };
  }

  hint() {
    let i = this.sel;
    if (i < 0 || this.locked.has(i) || this.values[i] === this.p.solution[i]) {
      const wrong = [], empty = [];
      this.values.forEach((d, j) => {
        if (this.locked.has(j)) return;
        if (!d) empty.push(j);
        else if (d !== this.p.solution[j]) wrong.push(j);
      });
      const pool = wrong.length ? wrong : empty;
      if (!pool.length) return false;
      i = pool[Math.floor(pool.length / 2)];
    }
    this.values[i] = this.p.solution[i];
    this.notes[i] = 0;
    this.locked.add(i);
    this.checked.delete(i);
    this.sel = i;
    this.render();
    return true;
  }

  reveal() {
    this.values = this.p.solution.slice();
    this.notes.fill(0);
    this.checked.clear();
    this.render();
  }
}
