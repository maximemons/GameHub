/**
 * GameHub — plateau de mots fléchés : cases définitions, saisie au clavier (physique ou à l'écran).
 */
import { wordsAt, cellsOf } from "../games/mots-fleches.js";

const AZERTY = ["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"];

export class MotsFlechesBoard {
  constructor(boardEl, padEl, ctx) {
    this.el = boardEl;
    this.pad = padEl;
    this.ctx = ctx;
    this.checked = new Set();
  }

  load(puzzle, progress) {
    this.p = puzzle;
    this.values = progress?.values?.map((r) => r.slice()) ||
      puzzle.grid.map((row) => row.map((cell) => (cell.t === "L" && cell.given ? cell.sol : "")));
    this.notes = progress?.notes?.map((r) => r.slice()) || puzzle.grid.map((row) => row.map(() => ""));
    this.notesMode = false;
    this.locked = new Set(progress?.locked || []);
    puzzle.grid.forEach((row, r) => row.forEach((cell, c) => cell.given && this.locked.add(`${r},${c}`)));
    this.word = puzzle.words[0];
    this.sel = cellsOf(this.word).find(([r, c]) => !this.values[r][c]) || [this.word.r, this.word.c];
    this.checked.clear();
    this.build();
    this.render();
  }

  progress() {
    return { values: this.values, notes: this.notes, locked: [...this.locked] };
  }

  build() {
    const { rows, cols, grid } = this.p;
    this.el.className = "board mots";
    this.el.style.setProperty("--cols", cols);
    this.el.style.setProperty("--rows", rows);

    this.bar = document.createElement("div");
    this.bar.className = "defbar";
    this.bar.setAttribute("aria-live", "polite");

    const g = document.createElement("div");
    g.className = "mgrid";
    g.setAttribute("role", "grid");
    g.setAttribute("aria-label", "Grille de mots fléchés");
    this.cells = {};
    grid.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (cell.t === "L") {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "cell";
          b.addEventListener("click", () => this.select(r, c));
          this.cells[`${r},${c}`] = b;
          g.append(b);
        } else if (cell.t === "D") {
          const d = document.createElement("div");
          d.className = "mdef";
          const parts = [];
          if (cell.right) parts.push(`<span class="arr r"><b>${cell.right}</b>▸</span>`);
          if (cell.down) parts.push(`<span class="arr d"><b>${cell.down}</b>▾</span>`);
          d.innerHTML = parts.join("");
          d.addEventListener("click", () => {
            const w = this.p.words.find((x) => x.n === (cell.right || cell.down));
            if (w) this.select(w.r, w.c, w);
          });
          g.append(d);
        } else {
          const d = document.createElement("div");
          d.className = "mblank";
          g.append(d);
        }
      })
    );

    // Liste des définitions
    const list = document.createElement("div");
    list.className = "deflist";
    this.defItems = {};
    for (const [dir, title] of [["right", "→ Horizontalement"], ["down", "↓ Verticalement"]]) {
      const box = document.createElement("div");
      const h = document.createElement("h2");
      h.textContent = title;
      const ol = document.createElement("ul");
      this.p.words.filter((w) => w.dir === dir).forEach((w) => {
        const li = document.createElement("li");
        const b = document.createElement("button");
        b.type = "button";
        b.innerHTML = `<b>${w.n}</b> ${escapeHTML(w.def)} <span class="len">(${w.len})</span>`;
        b.addEventListener("click", () => this.select(w.r, w.c, w));
        li.append(b);
        ol.append(li);
        this.defItems[w.n] = li;
      });
      box.append(h, ol);
      list.append(box);
    }
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.append(list);

    this.el.replaceChildren(this.bar, g);
    this.defPanel = panel;

    // Clavier AZERTY à l'écran
    const kb = document.createElement("div");
    kb.className = "kbd";
    AZERTY.forEach((line, li) => {
      const row = document.createElement("div");
      row.className = "kbd-row";
      [...line].forEach((ch) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "key";
        b.textContent = ch;
        b.addEventListener("click", () => this.type(ch));
        row.append(b);
      });
      if (li === 2) {
        const notes = document.createElement("button");
        notes.type = "button";
        notes.className = "key wide";
        notes.textContent = "✎";
        notes.title = "Notes : lettres possibles (ou Maj + lettre au clavier)";
        notes.setAttribute("aria-label", "Mode notes");
        notes.addEventListener("click", () => { this.notesMode = !this.notesMode; this.render(); });
        this.notesBtn = notes;
        row.append(notes);
        const del = document.createElement("button");
        del.type = "button";
        del.className = "key wide";
        del.textContent = "⌫";
        del.setAttribute("aria-label", "Effacer");
        del.addEventListener("click", () => this.erase());
        row.append(del);
      }
      kb.append(row);
    });
    this.pad.className = "pad";
    // Clavier juste sous la grille, définitions ensuite
    this.pad.replaceChildren(kb, panel);
  }

  select(r, c, word = null) {
    const ws = wordsAt(this.p, r, c);
    if (word) this.word = word;
    else if (this.sel && this.sel[0] === r && this.sel[1] === c && ws.length > 1) this.word = ws.find((w) => w !== this.word) || ws[0];
    else if (!ws.includes(this.word)) this.word = ws[0];
    this.sel = word ? (cellsOf(word).find(([rr, cc]) => !this.values[rr][cc]) || [word.r, word.c]) : [r, c];
    this.render();
  }

  type(ch, asNote = false) {
    if (!this.sel || this.done) return;
    const [r, c] = this.sel;
    const k = `${r},${c}`;
    // Notes : on ajoute / retire une lettre possible, sans avancer
    if (asNote || this.notesMode) {
      if (this.locked.has(k) || this.values[r][c]) return;
      const cur = this.notes[r][c];
      this.notes[r][c] = cur.includes(ch) ? cur.replace(ch, "") : [...cur + ch].sort().join("").slice(0, 6);
      this.render();
      this.ctx.onChange();
      return;
    }
    if (!this.locked.has(k)) {
      this.values[r][c] = ch;
      this.notes[r][c] = "";
      this.checked.delete(k);
    }
    // Case suivante du mot
    const cs = cellsOf(this.word);
    const i = cs.findIndex(([rr, cc]) => rr === r && cc === c);
    const rest = cs.slice(i + 1);
    const next = rest.find(([rr, cc]) => !this.values[rr][cc] && !this.locked.has(`${rr},${cc}`)) || rest[0];
    if (next) this.sel = next;
    this.render();
    this.ctx.onChange();
  }

  erase() {
    if (!this.sel || this.done) return;
    const [r, c] = this.sel;
    const k = `${r},${c}`;
    if (this.values[r][c] && !this.locked.has(k)) {
      this.values[r][c] = "";
    } else if (this.notes[r][c]) {
      this.notes[r][c] = "";
    } else {
      const cs = cellsOf(this.word);
      const i = cs.findIndex(([rr, cc]) => rr === r && cc === c);
      if (i > 0) {
        this.sel = cs[i - 1];
        const [pr, pc] = this.sel;
        if (!this.locked.has(`${pr},${pc}`)) { this.values[pr][pc] = ""; this.notes[pr][pc] = ""; }
      }
    }
    this.checked.delete(this.sel.join());
    this.render();
    this.ctx.onChange();
  }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const ch = e.key.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
    if (/^[A-Z]$/.test(ch)) { this.type(ch, e.shiftKey); return true; }
    if (e.key === "Backspace" || e.key === "Delete") { this.erase(); return true; }
    if (e.key === " " || e.key === "Enter") {
      if (this.sel) this.select(this.sel[0], this.sel[1]);
      return true;
    }
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (mv && this.sel) {
      let [r, c] = this.sel;
      for (let s = 0; s < Math.max(this.p.rows, this.p.cols); s++) {
        r += mv[0]; c += mv[1];
        if (r < 0 || c < 0 || r >= this.p.rows || c >= this.p.cols) break;
        if (this.cells[`${r},${c}`]) {
          const ws = wordsAt(this.p, r, c);
          const want = mv[0] ? "down" : "right";
          this.word = ws.find((w) => w.dir === want) || ws[0];
          this.sel = [r, c];
          break;
        }
      }
      this.render();
      return true;
    }
    return false;
  }

  render() {
    const inWord = new Set(cellsOf(this.word).map((x) => x.join()));
    const selKey = this.sel?.join();
    const live = this.ctx.prefs().liveErrors;
    for (const [k, b] of Object.entries(this.cells)) {
      const [r, c] = k.split(",").map(Number);
      const v = this.values[r][c];
      const n = this.notes[r][c];
      if (v) b.textContent = v;
      else if (n) b.innerHTML = `<span class="mnotes">${n}</span>`;
      else b.textContent = "";
      b.classList.toggle("sel", k === selKey);
      b.classList.toggle("peer", k !== selKey && inWord.has(k));
      b.classList.toggle("given", this.locked.has(k));
      b.classList.toggle("err", this.checked.has(k) || (live && !!v && v !== this.p.grid[r][c].sol));
    }
    this.notesBtn.setAttribute("aria-pressed", String(this.notesMode));
    this.bar.classList.toggle("notes-on", this.notesMode);
    this.bar.innerHTML = (this.notesMode ? `<span class="notes-tag">✎ Notes</span>` : "") + (this.word
      ? `<b>${this.word.n} ${this.word.dir === "right" ? "→" : "↓"}</b> ${escapeHTML(this.word.def)} <span class="len">(${this.word.len} lettres)</span>`
      : "");
    for (const [n, li] of Object.entries(this.defItems)) {
      li.classList.toggle("on", Number(n) === this.word?.n);
      const w = this.p.words.find((x) => x.n === Number(n));
      li.classList.toggle("found", cellsOf(w).every(([r, c]) => this.values[r][c] === this.p.grid[r][c].sol) && live);
    }
  }

  isSolved() {
    return Object.keys(this.cells).every((k) => {
      const [r, c] = k.split(",").map(Number);
      return this.values[r][c] === this.p.grid[r][c].sol;
    });
  }

  check() {
    this.checked = new Set();
    let empty = 0;
    for (const k of Object.keys(this.cells)) {
      const [r, c] = k.split(",").map(Number);
      const v = this.values[r][c];
      if (!v) empty++;
      else if (v !== this.p.grid[r][c].sol) this.checked.add(k);
    }
    this.render();
    return { errors: this.checked.size, empty };
  }

  hint() {
    const ok = ([r, c]) => this.values[r][c] === this.p.grid[r][c].sol;
    let target = this.sel && !ok(this.sel) ? this.sel : null;
    if (!target) target = cellsOf(this.word).find((x) => !ok(x));
    if (!target) {
      const all = Object.keys(this.cells).map((k) => k.split(",").map(Number));
      target = all.find((x) => this.values[x[0]][x[1]] && !ok(x)) || all.find((x) => !ok(x));
    }
    if (!target) return false;
    const [r, c] = target;
    this.values[r][c] = this.p.grid[r][c].sol;
    this.notes[r][c] = "";
    this.locked.add(`${r},${c}`);
    this.checked.delete(`${r},${c}`);
    this.sel = target;
    if (!wordsAt(this.p, r, c).includes(this.word)) this.word = wordsAt(this.p, r, c)[0];
    this.render();
    return true;
  }

  reveal() {
    this.values = this.p.grid.map((row) => row.map((cell) => (cell.t === "L" ? cell.sol : "")));
    this.notes = this.notes.map((row) => row.map(() => ""));
    this.checked.clear();
    this.render();
  }
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}
