/**
 * GameHub — hasard.
 *
 * Toutes les grilles sont tirées avec crypto.getRandomValues (jamais Math.random) :
 *  - entiers tirés par rejet, sans biais du modulo ;
 *  - mélanges de Fisher-Yates.
 * Les valeurs sont lues par paquets de 256 pour rester rapides pendant la génération.
 */

const BUF = new Uint32Array(256);
let idx = BUF.length;

function u32() {
  if (idx >= BUF.length) {
    crypto.getRandomValues(BUF);
    idx = 0;
  }
  return BUF[idx++];
}

/** Entier uniforme dans [0, n). */
export function randInt(n) {
  if (n <= 1) return 0;
  const limit = Math.floor(0x100000000 / n) * n;
  let x;
  do x = u32();
  while (x >= limit);
  return x % n;
}

/** Entier uniforme dans [min, max] (bornes incluses). */
export const randomInt = (min, max) => min + randInt(max - min + 1);

/** Vrai avec la probabilité p. */
export const chance = (p) => randInt(1_000_000) < p * 1_000_000;

/** Un élément au hasard. */
export const pick = (arr) => arr[randInt(arr.length)];

/** Copie mélangée (Fisher-Yates). */
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Nombre de bits à 1 (masques de chiffres). */
export function popcount(m) {
  let n = 0;
  while (m) {
    m &= m - 1;
    n++;
  }
  return n;
}
