/**
 * GameHub — export des grilles en SVG (vectoriel, idéal pour imprimer) et en PNG.
 *
 * Trois contenus : la grille vierge, la partie en cours, ou la solution.
 * Le SVG est dessiné à partir des données de la grille (pas une capture d'écran) ;
 * le PNG est ce même SVG rendu dans un canvas, en haute définition.
 */

const INK = "#1A1F2E";
const MUTED = "#5B6275";
const LINE = "#9AA1B4";
const FILL = "#3550E6"; // chiffres et lettres ajoutés (partie ou solution)
const DARK = "#2B3040";
const SOFT = "#E9ECF4";
const FONT = "Helvetica, Arial, sans-serif";

/* Petits chiffres notés (bits 1..9) dans une case, en 3×3. */
function noteDigits(x, y, cs, mask) {
  let out = "";
  for (let d = 1; d <= 9; d++) {
    if (!(mask & (1 << d))) continue;
    const col = (d - 1) % 3, row = Math.floor((d - 1) / 3);
    out += text(x + (col + 0.5) * (cs / 3), y + (row + 0.5) * (cs / 3) + 3.5, d, { size: 10, fill: MUTED, anchor: "middle" });
  }
  return out;
}

export const GAME_NAMES = { sudoku: "Sudoku", kakuro: "Kakuro", logigramme: "Logigramme", "mots-fleches": "Mots fléchés" };
const GAME_COLORS = { sudoku: "#3550E6", kakuro: "#C46A00", logigramme: "#12805A", "mots-fleches": "#C0367A" };
const MODE_NAMES = { blank: "Grille vierge", progress: "Ma partie", solution: "Solution" };

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch]);

function text(x, y, s, { size = 14, weight = 400, fill = INK, anchor = "start", extra = "" } = {}) {
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${extra}>${esc(s)}</text>`;
}

function wrap(s, maxChars) {
  const lines = [];
  let cur = "";
  for (const w of String(s).split(/\s+/)) {
    if ((cur + " " + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Cadre commun : titre, sous-titre, contenu, pied de page. */
function frame(puzzle, mode, levelLabel, width, bodyHeight, body) {
  const M = 24, top = 70;
  const W = width + M * 2;
  const H = top + bodyHeight + 44;
  const color = GAME_COLORS[puzzle.game];
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date());
  return {
    width: W,
    height: H,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="100%" height="100%" fill="#FFFFFF"/>
<rect x="${M}" y="22" width="6" height="30" rx="3" fill="${color}"/>
${text(M + 16, 44, GAME_NAMES[puzzle.game], { size: 22, weight: 700 })}
${text(W - M, 44, `${levelLabel} · ${MODE_NAMES[mode]}`, { size: 13, weight: 600, fill: MUTED, anchor: "end" })}
<g transform="translate(${M},${top})">
${body}
</g>
${text(M, H - 18, "GameHub", { size: 11, weight: 700, fill: MUTED })}
${text(W - M, H - 18, date, { size: 11, fill: MUTED, anchor: "end" })}
</svg>`,
  };
}

/* ---------- Sudoku ---------- */

function sudokuSVG(p, prog, mode) {
  const cs = 44, N = 9, size = cs * N;
  let out = "";
  for (let i = 0; i < 81; i++) {
    const r = (i / 9) | 0, c = i % 9;
    const given = p.puzzle[i];
    const v = given || (mode === "solution" ? p.solution[i] : mode === "progress" ? prog?.values?.[i] || 0 : 0);
    if (!v && mode === "progress" && prog?.notes?.[i]) out += noteDigits(c * cs, r * cs, cs, prog.notes[i]);
    if (!v) continue;
    out += text(c * cs + cs / 2, r * cs + cs / 2 + 8, v, { size: 24, weight: given ? 700 : 500, fill: given ? INK : FILL, anchor: "middle" });
  }
  for (let k = 0; k <= N; k++) {
    const thick = k % 3 === 0;
    const w = thick ? 2.5 : 1;
    const col = thick ? INK : LINE;
    out += `<line x1="${k * cs}" y1="0" x2="${k * cs}" y2="${size}" stroke="${col}" stroke-width="${w}"/>`;
    out += `<line x1="0" y1="${k * cs}" x2="${size}" y2="${k * cs}" stroke="${col}" stroke-width="${w}"/>`;
  }
  return { width: size, height: size, body: out };
}

/* ---------- Kakuro ---------- */

function kakuroSVG(p, prog, mode) {
  const cs = 44, S = p.size, size = cs * S;
  let out = "";
  p.grid.forEach((row, r) =>
    row.forEach((cell, c) => {
      const x = c * cs, y = r * cs;
      if (cell.t === "clue") {
        out += `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" fill="${DARK}"/>`;
        if (cell.down || cell.right) {
          out += `<line x1="${x}" y1="${y}" x2="${x + cs}" y2="${y + cs}" stroke="#FFFFFF" stroke-width="1"/>`;
          if (cell.right) out += text(x + cs - 5, y + 16, cell.right, { size: 13, weight: 700, fill: "#FFFFFF", anchor: "end" });
          if (cell.down) out += text(x + 5, y + cs - 6, cell.down, { size: 13, weight: 700, fill: "#FFFFFF" });
        }
      } else {
        const given = cell.given;
        const v = given || (mode === "solution" ? p.solution[r][c] : mode === "progress" ? prog?.values?.[r]?.[c] || 0 : 0);
        if (v) out += text(x + cs / 2, y + cs / 2 + 8, v, { size: 22, weight: given ? 700 : 500, fill: given ? INK : FILL, anchor: "middle" });
        else if (mode === "progress" && prog?.notes?.[r]?.[c]) out += noteDigits(x, y, cs, prog.notes[r][c]);
      }
    })
  );
  for (let k = 0; k <= S; k++) {
    out += `<line x1="${k * cs}" y1="0" x2="${k * cs}" y2="${size}" stroke="${INK}" stroke-width="1"/>`;
    out += `<line x1="0" y1="${k * cs}" x2="${size}" y2="${k * cs}" stroke="${INK}" stroke-width="1"/>`;
  }
  out += `<rect x="0" y="0" width="${size}" height="${size}" fill="none" stroke="${INK}" stroke-width="2.5"/>`;
  return { width: size, height: size, body: out };
}

/* ---------- Logigramme ---------- */

function logiSVG(p, prog, mode, layout, markKey, truth) {
  const { k, n, categories: cats } = p;
  const { rows, cols, show } = layout(k);
  const cs = 26;
  const longest = (list) => Math.max(...list.map((s) => s.length));
  const labelW = Math.ceil(longest(rows.flatMap((c) => cats[c].values)) * 7.2) + 14;
  const catW = 24;
  const headH = Math.ceil(longest(cols.flatMap((c) => cats[c].values)) * 6.8) + 14;
  const catH = 24;
  const gx = catW + labelW, gy = catH + headH;
  const gridW = gx + cols.length * n * cs;
  const gridH = gy + rows.length * n * cs;
  let out = "";

  // En-têtes de colonnes
  cols.forEach((cc, ci) => {
    const x0 = gx + ci * n * cs;
    out += `<rect x="${x0}" y="0" width="${n * cs}" height="${catH}" fill="${SOFT}" stroke="${INK}" stroke-width="1"/>`;
    out += text(x0 + (n * cs) / 2, 16, cats[cc].label, { size: 12, weight: 700, anchor: "middle" });
    cats[cc].values.forEach((v, vi) => {
      const x = x0 + vi * cs + cs / 2 + 4, y = gy - 7;
      out += text(x, y, v, { size: 12, extra: `transform="rotate(-90 ${x} ${y})"` });
    });
  });
  // Lignes
  rows.forEach((rc, ri) => {
    const y0 = gy + ri * n * cs;
    out += `<rect x="0" y="${y0}" width="${catW}" height="${n * cs}" fill="${SOFT}" stroke="${INK}" stroke-width="1"/>`;
    const tx = 16, ty = y0 + (n * cs) / 2;
    out += text(tx, ty, cats[rc].label, { size: 12, weight: 700, anchor: "middle", extra: `transform="rotate(-90 ${tx} ${ty})"` });
    cats[rc].values.forEach((v, vi) => {
      out += text(gx - 7, y0 + vi * cs + cs / 2 + 4, v, { size: 12, anchor: "end" });
    });
    cols.forEach((cc, ci) => {
      if (!show(ri, ci)) return;
      const x0 = gx + ci * n * cs;
      for (let a = 0; a < n; a++)
        for (let b = 0; b < n; b++) {
          const key = markKey(rc, a, cc, b);
          let m = 0;
          if (mode === "progress") m = prog?.marks?.[key] || 0;
          if (mode === "solution") m = truth(p, rc, a, cc, b) ? 2 : 0;
          if (m) out += text(x0 + b * cs + cs / 2, y0 + a * cs + cs / 2 + 6, m === 2 ? "✓" : "✗", { size: 16, weight: 700, fill: m === 2 ? FILL : MUTED, anchor: "middle" });
        }
      for (let t = 0; t <= n; t++) {
        const w = t === 0 || t === n ? 2 : 0.8;
        out += `<line x1="${x0 + t * cs}" y1="${y0}" x2="${x0 + t * cs}" y2="${y0 + n * cs}" stroke="${t === 0 || t === n ? INK : LINE}" stroke-width="${w}"/>`;
        out += `<line x1="${x0}" y1="${y0 + t * cs}" x2="${x0 + n * cs}" y2="${y0 + t * cs}" stroke="${t === 0 || t === n ? INK : LINE}" stroke-width="${w}"/>`;
      }
    });
  });
  // Lignes de séparation des libellés
  rows.forEach((rc, ri) => cats[rc].values.forEach((_, vi) => {
    const y = gy + ri * n * cs + (vi + 1) * cs;
    out += `<line x1="${catW}" y1="${y}" x2="${gx}" y2="${y}" stroke="${vi === n - 1 ? INK : LINE}" stroke-width="${vi === n - 1 ? 1.5 : 0.6}"/>`;
  }));

  // Indices
  const width = Math.max(gridW, 560);
  const maxChars = Math.floor(width / 7.4);
  let y = gridH + 36;
  out += text(0, y, "Indices", { size: 15, weight: 700 });
  y += 8;
  p.clues.forEach((c, i) => {
    wrap(c, maxChars - 4).forEach((line, li) => {
      y += 20;
      if (li === 0) out += text(0, y, `${i + 1}.`, { size: 13, weight: 700, fill: GAME_COLORS.logigramme });
      out += text(24, y, line, { size: 13 });
    });
  });
  if (mode === "solution") {
    y += 34;
    out += text(0, y, "Réponse", { size: 15, weight: 700 });
    y += 8;
    for (let i = 0; i < n; i++) {
      y += 20;
      const vals = cats.slice(1).map((cat, c) => cat.values[p.solution[c + 1][i]]);
      out += text(0, y, `${cats[0].values[i]} : ${vals.join(", ")}`, { size: 13 });
    }
  }
  return { width, height: y + 6, body: out };
}

/* ---------- Mots fléchés ---------- */

function motsSVG(p, prog, mode) {
  const cs = 40;
  const gw = p.cols * cs, gh = p.rows * cs;
  let out = "";
  p.grid.forEach((row, r) =>
    row.forEach((cell, c) => {
      const x = c * cs, y = r * cs;
      if (cell.t === "X") out += `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" fill="${DARK}"/>`;
      else if (cell.t === "D") {
        out += `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" fill="${SOFT}"/>`;
        const both = cell.right && cell.down;
        if (cell.right) out += text(x + cs - 4, y + (both ? 16 : cs / 2 + 5), `${cell.right} ▸`, { size: 11, weight: 700, anchor: "end" });
        if (cell.down) out += text(x + cs / 2, y + cs - 5, `${cell.down} ▾`, { size: 11, weight: 700, anchor: "middle" });
        if (both) out += `<line x1="${x + 3}" y1="${y + cs / 2 + 1}" x2="${x + cs - 3}" y2="${y + cs / 2 + 1}" stroke="${LINE}" stroke-width="0.8"/>`;
      } else {
        const v = cell.given ? cell.sol : mode === "solution" ? cell.sol : mode === "progress" ? prog?.values?.[r]?.[c] || "" : "";
        if (v) out += text(x + cs / 2, y + cs / 2 + 8, v, { size: 22, weight: cell.given ? 700 : 500, fill: cell.given ? INK : FILL, anchor: "middle" });
        else if (mode === "progress" && prog?.notes?.[r]?.[c]) {
          const n = prog.notes[r][c];
          [n.slice(0, 3), n.slice(3)].filter(Boolean).forEach((line, li) =>
            (out += text(x + cs / 2, y + 16 + li * 12, line.split("").join(" "), { size: 10, fill: MUTED, anchor: "middle" })));
        }
      }
    })
  );
  for (let k = 0; k <= p.cols; k++) out += `<line x1="${k * cs}" y1="0" x2="${k * cs}" y2="${gh}" stroke="${INK}" stroke-width="1"/>`;
  for (let k = 0; k <= p.rows; k++) out += `<line x1="0" y1="${k * cs}" x2="${gw}" y2="${k * cs}" stroke="${INK}" stroke-width="1"/>`;
  out += `<rect x="0" y="0" width="${gw}" height="${gh}" fill="none" stroke="${INK}" stroke-width="2.5"/>`;

  // Définitions sur deux colonnes
  const width = Math.max(gw, 600);
  const colW = (width - 24) / 2;
  const maxChars = Math.floor(colW / 6.9);
  let maxY = gh;
  [["right", "→ Horizontalement"], ["down", "↓ Verticalement"]].forEach(([dir, title], idx) => {
    const x0 = idx * (colW + 24);
    let y = gh + 36;
    out += text(x0, y, title, { size: 15, weight: 700 });
    y += 6;
    p.words.filter((w) => w.dir === dir).forEach((w) => {
      wrap(`${w.def} (${w.len})`, maxChars - 4).forEach((line, li) => {
        y += 19;
        if (li === 0) out += text(x0, y, String(w.n), { size: 12.5, weight: 700, fill: GAME_COLORS["mots-fleches"] });
        out += text(x0 + 24, y, line, { size: 12.5 });
      });
    });
    maxY = Math.max(maxY, y);
  });
  return { width, height: maxY + 6, body: out };
}

/* ---------- API ---------- */

/**
 * @param {object} puzzle  grille générée
 * @param {object} progress  état du joueur (board.progress())
 * @param {"blank"|"progress"|"solution"} mode
 * @param {object} helpers  { levelLabel, logigramme: { layout, markKey, truth } }
 */
export function toSVG(puzzle, progress, mode, helpers) {
  let part;
  if (puzzle.game === "sudoku") part = sudokuSVG(puzzle, progress, mode);
  else if (puzzle.game === "kakuro") part = kakuroSVG(puzzle, progress, mode);
  else if (puzzle.game === "logigramme") {
    const { layout, markKey, truth } = helpers.logigramme;
    part = logiSVG(puzzle, progress, mode, layout, markKey, truth);
  } else part = motsSVG(puzzle, progress, mode);
  return frame(puzzle, mode, helpers.levelLabel, part.width, part.height, part.body);
}

/** Rend le SVG dans un canvas et renvoie un PNG (Blob), en 2× pour l'impression. */
export function toPNG({ svg, width, height }, scale = 2) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG impossible"))), "image/png");
    };
    img.onerror = () => reject(new Error("Rendu du SVG impossible"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function fileName(puzzle, mode, ext) {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const suffix = mode === "solution" ? "-solution" : mode === "progress" ? "-partie" : "";
  return `gamehub-${puzzle.game}-${puzzle.level}${suffix}-${stamp}.${ext}`;
}
