/**
 * GameHub — plateau de logigramme : indices à cocher, grille en escalier ✗ / ✓, tableau réponse.
 */
import { layout, markKey, truth, check as checkMarks } from "../games/logigramme.js";

export class LogigrammeBoard {
  constructor(boardEl, padEl, ctx) {
    this.el = boardEl;
    this.pad = padEl;
    this.ctx = ctx;
    this.errors = new Set();
  }

  load(puzzle, progress) {
    this.p = puzzle;
    this.marks = { ...(progress?.marks || {}) };
    this.struck = new Set(progress?.struck || []);
    this.hinted = new Set(progress?.hinted || []);
    this.errors.clear();
    this.build();
    this.render();
  }

  progress() {
    return { marks: this.marks, struck: [...this.struck], hinted: [...this.hinted] };
  }

  build() {
    const { k, n, categories: cats } = this.p;
    const { rows, cols, show } = layout(k);
    this.el.className = "board logi";

    // Indices
    const clues = document.createElement("ol");
    clues.className = "clues";
    this.p.clues.forEach((text, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.title = "Toucher pour barrer l’indice";
      b.addEventListener("click", () => {
        this.struck.has(i) ? this.struck.delete(i) : this.struck.add(i);
        this.render();
        this.ctx.onChange(true);
      });
      li.append(b);
      clues.append(li);
    });
    this.clueItems = [...clues.children];

    // Grille en escalier
    const table = document.createElement("table");
    table.className = "lgrid";
    const thead = document.createElement("thead");
    const h1 = document.createElement("tr");
    const corner = document.createElement("th");
    corner.colSpan = 2;
    corner.rowSpan = 2;
    corner.className = "corner";
    h1.append(corner);
    cols.forEach((c) => {
      const th = document.createElement("th");
      th.colSpan = n;
      th.className = "cat";
      th.textContent = cats[c].label;
      h1.append(th);
    });
    const h2 = document.createElement("tr");
    cols.forEach((c) =>
      cats[c].values.forEach((v, vi) => {
        const th = document.createElement("th");
        th.className = "vlabel" + (vi === n - 1 ? " gend" : "");
        th.innerHTML = `<span>${v}</span>`;
        h2.append(th);
      })
    );
    thead.append(h1, h2);

    const tbody = document.createElement("tbody");
    this.cells = {};
    rows.forEach((rc, ri) => {
      cats[rc].values.forEach((rv, rvi) => {
        const tr = document.createElement("tr");
        if (rvi === n - 1) tr.className = "gend";
        if (rvi === 0) {
          const th = document.createElement("th");
          th.rowSpan = n;
          th.className = "rcat";
          th.innerHTML = `<span>${cats[rc].label}</span>`;
          tr.append(th);
        }
        const lab = document.createElement("th");
        lab.className = "hlabel";
        lab.textContent = rv;
        tr.append(lab);
        cols.forEach((cc, ci) => {
          for (let cv = 0; cv < n; cv++) {
            const td = document.createElement("td");
            if (cv === n - 1) td.className = "gend";
            if (show(ri, ci)) {
              const key = markKey(rc, rvi, cc, cv);
              const b = document.createElement("button");
              b.type = "button";
              b.setAttribute("aria-label", `${rv} et ${cats[cc].values[cv]}`);
              b.addEventListener("click", () => this.tap(key, rc, rvi, cc, cv));
              td.append(b);
              this.cells[key] = b;
            } else td.classList.add("off");
            tr.append(td);
          }
        });
        tbody.append(tr);
      });
    });
    table.append(thead, tbody);
    const scroller = document.createElement("div");
    scroller.className = "lgrid-wrap";
    scroller.append(table);

    // Tableau réponse (rempli à partir des ✓)
    this.answer = document.createElement("table");
    this.answer.className = "answer";

    const h = (t) => { const e = document.createElement("h2"); e.textContent = t; return e; };
    const p1 = document.createElement("div");
    p1.className = "panel";
    p1.append(h("Indices"), clues);
    const p2 = document.createElement("div");
    p2.className = "panel";
    p2.append(h("Réponse"), this.answer);
    this.el.replaceChildren(p1, scroller, p2);
    this.pad.className = "pad";
    this.pad.replaceChildren();
  }

  tap(key, c1, v1, c2, v2) {
    if (this.done || this.hinted.has(key)) return;
    const next = ((this.marks[key] || 0) + 1) % 3;
    if (next) this.marks[key] = next;
    else delete this.marks[key];
    this.errors.delete(key);
    if (next === 2 && this.ctx.prefs().autoCross) this.cross(c1, v1, c2, v2);
    this.render();
    this.ctx.onChange();
  }

  /** ✓ posé : ✗ sur le reste de la ligne et de la colonne du même bloc. */
  cross(c1, v1, c2, v2) {
    for (let x = 0; x < this.p.n; x++) {
      for (const key of [x !== v2 && markKey(c1, v1, c2, x), x !== v1 && markKey(c1, x, c2, v2)]) {
        if (key && !this.marks[key]) this.marks[key] = 1;
      }
    }
  }

  key() {
    return false;
  }

  render() {
    const live = this.ctx.prefs().liveErrors ? checkMarks(this.p, this.marks).errors : new Set();
    for (const [key, b] of Object.entries(this.cells)) {
      const m = this.marks[key] || 0;
      b.textContent = m === 2 ? "✓" : m === 1 ? "✗" : "";
      b.className = m === 2 ? "yes" : m === 1 ? "no" : "";
      if (this.hinted.has(key)) b.classList.add("hinted");
      if (live.has(key) || this.errors.has(key)) b.classList.add("err");
    }
    this.clueItems.forEach((li, i) => li.classList.toggle("struck", this.struck.has(i)));

    // Réponse : pour chaque personne, la valeur cochée ✓ dans chaque catégorie
    const { k, n, categories: cats } = this.p;
    const head = `<tr>${cats.map((c) => `<th>${c.label}</th>`).join("")}</tr>`;
    const body = Array.from({ length: n }, (_, i) => {
      const cells = cats.map((cat, c) => {
        if (c === 0) return `<th>${cat.values[i]}</th>`;
        let found = "";
        for (let v = 0; v < n; v++) if (this.marks[markKey(0, i, c, v)] === 2) found = cat.values[v];
        return `<td>${found || "<span class='muted'>?</span>"}</td>`;
      });
      return `<tr>${cells.join("")}</tr>`;
    }).join("");
    this.answer.innerHTML = `<thead>${head}</thead><tbody>${body}</tbody>`;
    void k;
  }

  isSolved() {
    return checkMarks(this.p, this.marks).solved;
  }

  check() {
    this.errors = checkMarks(this.p, this.marks).errors;
    let missing = 0;
    for (const key of Object.keys(this.cells)) if (!this.marks[key]) missing++;
    this.render();
    return { errors: this.errors.size, empty: missing };
  }

  hint() {
    // D'abord corriger une erreur, sinon donner un ✓ manquant (en priorité dans les lignes des prénoms)
    const errs = checkMarks(this.p, this.marks).errors;
    if (errs.size) {
      const key = [...errs][0];
      const t = this.trueFor(key);
      this.marks[key] = t ? 2 : 1;
      this.hinted.add(key);
      this.render();
      return true;
    }
    const keys = Object.keys(this.cells).sort((a, b) => a.startsWith("0.") === b.startsWith("0.") ? 0 : a.startsWith("0.") ? -1 : 1);
    for (const key of keys) {
      if (this.trueFor(key) && this.marks[key] !== 2) {
        this.marks[key] = 2;
        this.hinted.add(key);
        const [[c1, v1], [c2, v2]] = key.split("|").map((s) => s.split(".").map(Number));
        if (this.ctx.prefs().autoCross) this.cross(c1, v1, c2, v2);
        this.render();
        return true;
      }
    }
    return false;
  }

  trueFor(key) {
    const [[c1, v1], [c2, v2]] = key.split("|").map((s) => s.split(".").map(Number));
    return truth(this.p, c1, v1, c2, v2);
  }

  reveal() {
    for (const key of Object.keys(this.cells)) this.marks[key] = this.trueFor(key) ? 2 : 1;
    this.errors.clear();
    this.render();
  }
}
