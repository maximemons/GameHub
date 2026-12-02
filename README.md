# GameHub

Des grilles de jeux de réflexion à l’infini : **sudoku**, **kakuro**, **logigramme** et **mots fléchés**, à plusieurs niveaux de difficulté, avec vérification intégrée. On joue directement dans l’appli, ou on récupère la grille en **SVG** ou en **PNG** pour l’imprimer ou la partager. Pensé pour le téléphone, installable comme une appli (PWA). Fichiers statiques et service worker, sans serveur, sans compte, sans compilation : tout se passe dans le navigateur et fonctionne hors ligne.

## Les jeux

- **Sudoku** (Facile, Moyen, Difficile, Expert) :
  - grille 9×9 à **solution unique**, de 40 chiffres donnés en Facile à 23 en Expert ;
  - pavé 1 à 9 avec le nombre de chiffres restants, mode **✎ Notes** (chiffres possibles en petit), effacement ;
  - la ligne, la colonne et le bloc de la case choisie sont surlignés, ainsi que les chiffres identiques ;
  - un chiffre posé disparaît des notes voisines.
- **Kakuro** (Facile 5×5, Moyen 7×7, Difficile 9×9) :
  - motif symétrique, pas de suite d’une seule case, toutes les cases blanches se touchent ;
  - grille à **solution unique** : si une autre solution existe, un chiffre est offert là où elles diffèrent (case en gras) ;
  - aide aux **combinaisons** : pour la case choisie, « → 16 en 2 : 79 » (désactivable) ;
  - mode **✎ Notes** : chiffres possibles en petit ; un chiffre posé disparaît des notes de ses deux suites.
- **Logigramme** (Facile 3×3, Moyen 4×3, Difficile 4×4, Expert 5×4) :
  - prénoms, puis animaux, boissons, villes, sports, métiers, couleurs, desserts, âges…
  - indices de quatre sortes : « Emma boit du thé », « Léa n’a pas de chat », « La personne qui fait du judo est plus jeune que Hugo », « Paul habite à Lyon ou a un chien » ;
  - **solution unique** garantie ; à partir du niveau Moyen, chaque indice est indispensable ;
  - grille en escalier : une touche ✗, deux touches ✓, trois touches pour effacer. Un ✓ pose les ✗ autour (désactivable) ;
  - indices à barrer d’une touche, tableau **Réponse** rempli à partir des ✓.
- **Mots fléchés** (Facile jusqu’à 8×8, Moyen 10×10, Difficile 12×12) :
  - un dictionnaire de plus de 300 mots, chacun avec une définition simple (Facile, Moyen) et une plus subtile (Difficile) ;
  - les cases définitions portent un numéro et une flèche (▸ horizontal, ▾ vertical), la définition de la case choisie s’affiche au-dessus de la grille ;
  - lettres offertes : 25 % en Facile, 10 % en Moyen, aucune en Difficile ;
  - clavier AZERTY à l’écran, ou clavier physique (les accents sont ignorés). Toucher deux fois une case change de sens ;
  - mode **✎ Notes** : jusqu’à 6 lettres possibles par case, en petit. Au clavier physique, **Maj + lettre** ajoute ou retire une lettre possible sans changer de mode.

## Les notes (valeurs possibles)

Au sudoku, au kakuro et aux mots fléchés, le bouton **✎ Notes** fait passer la saisie en mode brouillon : chaque chiffre ou lettre tapé est ajouté (ou retiré, si on le retape) aux possibilités de la case, affichées en petit. On peut en mettre autant qu’on veut au sudoku et au kakuro (1 à 9), jusqu’à 6 lettres aux mots fléchés.

- Raccourcis : touche **N** au sudoku et au kakuro, **Maj + lettre** aux mots fléchés.
- **Effacer** sur une case vide vide ses notes.
- Poser la vraie valeur efface les notes de la case, et (sudoku, kakuro) retire ce chiffre des notes voisines.
- Les notes sont gardées avec la partie et apparaissent dans l’export **Ma partie**.

## Le cadre commun

- **Chrono** : il n’avance que quand la grille est à l’écran (pas en arrière-plan, pas dans une fenêtre ouverte).
- **Vérifier** : les erreurs passent en rouge, sinon « Aucune erreur. Encore 12 cases à remplir ».
- **Indice** : corrige d’abord une erreur, sinon remplit la case choisie (ou une case vide). Le nombre d’indices est noté.
- **Solution** : affiche tout ; la grille ne compte alors pas dans les scores.
- **Victoire** détectée automatiquement, avec le temps et le nombre d’indices, et une pluie de confettis.
- **Reprise** : la partie en cours de chaque jeu est gardée, même après fermeture du navigateur.
- **Clavier** : chiffres, lettres, flèches, retour arrière ; `N` bascule les notes au sudoku et au kakuro, `Maj + lettre` note une lettre aux mots fléchés.

## Récupérer la grille (SVG / PNG)

Le bouton **SVG / PNG** ouvre un aperçu et propose trois contenus :

- **Grille vierge** : à imprimer pour jouer sur papier ;
- **Ma partie** : la grille avec ce qui a déjà été rempli, notes comprises ;
- **Solution** : la grille complétée (et le tableau réponse pour le logigramme).

Le SVG est dessiné à partir des données de la grille (net à toutes les tailles, idéal pour l’impression) ; le PNG est le même dessin en haute définition (2×). Les indices du logigramme et les définitions des mots fléchés sont inclus sous la grille. Nom de fichier : `gamehub-sudoku-moyen-solution-2026-12-03.png`.

Exporter ne termine pas la partie : on continue à jouer dans l’appli.

## Des grilles honnêtes

- Tout le hasard passe par `crypto.getRandomValues`, jamais par `Math.random` ; entiers tirés par rejet (sans biais), mélanges de Fisher-Yates.
- Chaque grille est **vérifiée par un solveur** avant d’être proposée : une seule solution possible.
- La génération tourne dans un **Web Worker** : l’écran ne se fige pas, même pour un kakuro difficile (2 s au plus).

## Scores

Chaque grille terminée sans afficher la solution est notée (jeu, niveau, temps, indices). Les **meilleurs temps sans indice** sont présentés par jeu et par niveau. On peut couper les scores dans **Réglages › Garder les scores** ou les effacer d’un bouton. 200 grilles au plus.

## Réglages

- **Montrer les erreurs en direct** : désactivé par défaut.
- **Logigramme : croix automatiques autour d’un ✓** : activé par défaut.
- **Kakuro : afficher les combinaisons possibles** : activé par défaut.
- **Garder les scores** : activé par défaut.
- **Son et vibration** : désactivé par défaut.
- **Effacer les données de cet appareil** : parties, scores et réglages.

## Charte graphique

- **Logo** : quatre tuiles aux couleurs des quatre jeux, marquées d’une coche, d’un chiffre, d’une flèche et d’une lettre. Fichiers : `favicon.svg`, `favicon.ico`, `icons/`.
- **Couleurs** : chaque jeu a sa couleur, reprise par ses boutons, sa sélection et son onglet ; le reste reste neutre.

  | Rôle                      | Clair     | Sombre    |
  | ------------------------- | --------- | --------- |
  | Sudoku                    | `#3550E6` | `#8EA2FF` |
  | Kakuro                    | `#C46A00` | `#F2A541` |
  | Logigramme                | `#12805A` | `#4FD1A1` |
  | Mots fléchés              | `#C0367A` | `#F27DB4` |
  | Encre                     | `#1A1F2E` | `#E9ECF4` |
  | Fond                      | `#EEF0F6` | `#0F1220` |
  | Surface                   | `#FFFFFF` | `#181C2C` |
  | Erreur                    | `#C2372D` | `#FF7B70` |

- **Typographie** : *Space Grotesk* pour les titres, chiffres et lettres des grilles, *Figtree* pour le texte (Google Fonts). Les exports utilisent Helvetica / Arial pour s’afficher partout.
- **Formes** : boutons et niveaux en pilule, grilles à bord épais, pavés à touches arrondies.
- **Mouvement** : seuls la victoire (confettis) et le chargement bougent. Tout est coupé si le système demande moins d’animations.

---

## Lancer et héberger

Aucune installation : ce sont des fichiers statiques.

- En local : `npx serve .` puis `http://localhost:3000` (ou `python3 -m http.server`). Ouvrir `index.html` directement depuis le disque ne marche pas : les modules JavaScript demandent un serveur.
- En ligne : n’importe quel hébergement statique (GitHub Pages, Netlify, un serveur web…). Le service worker et l’installation demandent du HTTPS (ou `localhost`).

Après une mise à jour des fichiers, changer `VERSION` dans `sw.js` pour que les appareils récupèrent la nouvelle version.

## Ajouter des mots

Les mots fléchés viennent de `js/games/dictionnaire.js`, une ligne par mot :

```
MOT|définition simple|définition plus subtile
CHAT|Félin domestique|Il a neuf vies
```

Majuscules sans accents, 2 lettres au moins. Plus il y a de mots courts (2 à 5 lettres), plus les grilles sont denses.

## Données personnelles

GameHub ne demande **aucune donnée personnelle** : pas de compte, pas de nom, pas d’adresse.

- Les parties, scores et réglages restent dans le navigateur (`localStorage`) et **ne le quittent jamais** : pas de serveur, pas de mesure d’audience. Seules les polices sont chargées depuis Google Fonts.
- Les prénoms des logigrammes sont fictifs et tirés d’une liste fixe.
- « Effacer les données de cet appareil » supprime tout.

## Structure

```
index.html
css/style.css
js/app.js                     navigation, cadre des jeux (niveaux, chrono, vérifier, indice, solution), scores, export, réglages
js/random-core.js             hasard cryptographique : entiers sans biais, mélange
js/effects.js                 son, vibration, confettis
js/store.js                   stockage dans le navigateur : parties, scores, préférences
js/export.js                  dessin des grilles en SVG, rendu PNG, téléchargement
js/worker.js                  génération des grilles hors du fil principal
js/games/sudoku.js            génération à solution unique, solveur, conflits
js/games/kakuro.js            motif, remplissage, sommes, solveur, chiffres offerts, vérification par les règles
js/games/logigramme.js        catégories, indices, solveur, minimisation, vérification
js/games/mots-fleches.js      placement des mots croisés, cases définitions, numérotation
js/games/dictionnaire.js      mots et définitions des mots fléchés
js/boards/sudoku-board.js     plateau de sudoku : saisie, notes, surlignage
js/boards/kakuro-board.js     plateau de kakuro : cases indices, combinaisons, notes
js/boards/logigramme-board.js plateau de logigramme : indices, grille ✗ / ✓, réponse
js/boards/mots-fleches-board.js plateau de mots fléchés : définitions, clavier AZERTY, notes
sw.js                         service worker : hors ligne, cache des polices
manifest.webmanifest          installation sur l’écran d’accueil, raccourcis
icons/                        icônes de l’appli et badge
```

Données du navigateur (`localStorage`) :

```
gh:games    { sudoku | kakuro | logigramme | mots-fleches : { puzzle, level, progress, elapsed, hints, checks, done, revealed, startedAt } }
            progress : { values, notes (masques de chiffres ou lettres possibles), locked } — logigramme : { marks, struck, hinted }
gh:scores   [{ id, game, level, time (ms), hints, checks, createdAt }]  (200 au plus)
gh:prefs    { keepScores, sound, liveErrors, autoCross, combos, exportMode, levels: { jeu: niveau } }
```
