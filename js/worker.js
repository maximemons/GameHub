/**
 * GameHub — génération des grilles hors du fil principal (l'interface ne se fige pas).
 */
import * as sudoku from "./games/sudoku.js";
import * as kakuro from "./games/kakuro.js";
import * as logigramme from "./games/logigramme.js";
import * as motsFleches from "./games/mots-fleches.js";

const GAMES = { sudoku, kakuro, logigramme, "mots-fleches": motsFleches };

self.onmessage = ({ data: { id, game, level } }) => {
  try {
    const puzzle = GAMES[game].generate(level);
    self.postMessage({ id, puzzle: { ...puzzle, game, level } });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
};
