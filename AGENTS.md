# Instructions pour les agents (site LMBV)

Ce dépôt est le site public du championnat de beach-volley de la Ligue Martiniquaise de Beach-Volley (LMBV), publié sur GitHub Pages : https://jouyetmeyann.github.io/
Le guide détaillé pour Meyann est dans [GUIDE.md](GUIDE.md).

## Règles à respecter

1. Écrire tous les textes visibles en français.
2. Ne jamais utiliser le tiret cadratin « \u2014 » dans aucun fichier, texte, commentaire ou message de commit. Utiliser une virgule, deux-points ou des parenthèses. Dans le code, écrire `\u2014` pour le désigner si besoin.
3. Éviter les formules typées IA : pas de mots comme « crucial », « essentiel », « constitue », pas de conclusion « En résumé », pas d'émojis, pas de gras en excès, pas de listes à puces inutiles.
4. Ne jamais inventer de résultat, de score, de nom ou de classement. Les données viennent des documents officiels ou de la saisie de l'organisation.
5. Rester fidèle aux feuilles de l'organisation (poules, tableaux, horaires de Louis). En cas de doute ou de texte illisible, demander avant de modifier.
6. Ne modifier que ce qui est demandé. Garder le style du code existant.

## Sécurité

Le code organisateur ne doit jamais apparaître dans le dépôt, dans un commit, dans un message de commit, dans une documentation, dans un test ou dans un journal. Il est saisi une fois par l'organisateur dans son navigateur et vérifié par le serveur du direct.
Le script `.github/scripts/check.mjs` refuse la publication si ce code est détecté dans un fichier suivi. Il ne contient qu'une empreinte SHA-256, jamais le code.

## Organisation des fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html`, `404.html` | Pages HTML de base. Le site est une application monopage : `404.html` sert de repli pour les adresses comme `/etape-4` ou `/live/etape-4`. |
| `app.js` | Application principale : routes, affichage des pages, espace organisateur, saisie des scores, échanges avec le serveur du direct. |
| `core.mjs` | Logique du tournoi : équipes, poules, classement de poule, tableaux, forfaits. |
| `etape4.mjs` | Contenu de l'étape 4 (13 décembre 2026) : poules, ordre des matchs, arbitrage, et liste `BRACKET` du tableau final à 12 équipes (M1 à M20, finale, petite finale). Affiche aussi la page `/etape-4`. |
| `e4bracket.mjs` | Calcul du tableau final de l'étape 4 : remplissage d'après le classement des poules, propagation des vainqueurs et perdants, saisie et effacement des résultats. |
| `conducteur.mjs` | Conduite des matchs : terrains, file d'attente, matchs lançables, lancement et fin d'un match, alertes de terrain libre. |
| `plan-site.mjs` | Plan de la Plage du Coin, position des terrains, terrains par défaut et leur genre (1-2-3 hommes, 4-5-6 femmes). |
| `plan-site-img.mjs` | Image du plan, encodée dans le fichier. |
| `estime.mjs` | Horaires prévus et heures estimées en direct, fuseau America/Martinique. |
| `louis-brackets.mjs` | Tableaux à double élimination recopiés des feuilles de Louis, avec les replis documentés. |
| `classements-data.mjs` | Classements officiels, calendrier, règlement et charte. |
| `classement-general.mjs` | Barème et calcul du classement général. |
| `stats-data.mjs` | Statistiques et fiches joueurs, calculées à partir des classements officiels et des scores saisis. |
| `joueurs-seed.mjs` | Liste officielle des joueurs et joueuses. |
| `live-config.mjs` | Adresse du serveur du direct (`LIVE_API`). |
| `sw.js` | Service worker : garde le site ouvrable sans réseau. |
| `style.css` | Mise en forme. |
| `agenda/*.ics` | Fichiers d'agenda des étapes. |
| `.github/workflows/pages.yml` | Publication sur GitHub Pages à chaque push sur `main`. |
| `.github/workflows/check.yml` | Vérifications automatiques à chaque push. |

## Le direct

Les scores en direct sont stockés par un Cloudflare Worker gratuit, dont l'adresse est dans `live-config.mjs`. Le code du Worker n'est pas dans ce dépôt.
Chaque étape est un document identifié par son nom ; celui de l'étape 4 s'appelle `etape-4` et s'affiche sur `/live/etape-4`.
La lecture est publique. L'écriture demande le code organisateur, envoyé dans l'en-tête de la requête et vérifié côté serveur. L'organisateur le saisit une fois sur `/orga`, et le navigateur le garde.
Quand les poules d'un genre sont terminées, le tableau final de l'étape 4 se remplit seul : classement par victoires, puis ratio de points, puis confrontation directe.

## Terrains

Pour l'étape 4, les hommes jouent sur les terrains 1, 2 et 3, les femmes sur les terrains 4, 5 et 6. Le terrain 7 est optionnel et s'active par une case dans les réglages des terrains, côté organisateur. Il sert alors aux deux catégories.
Pour se réorganiser, l'organisateur peut lancer un match sur un terrain de l'autre catégorie avec « Autre terrain ».
Finales de l'étape 4 : finale hommes sur le terrain 1, petite finale hommes sur le 2, finale femmes sur le 4, petite finale femmes sur le 5.

## Tester et publier

Tester en local, depuis la racine du dépôt :

```
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000/ et naviguer avec les liens du site. Un rechargement direct d'une adresse comme `/etape-4` donne une erreur 404 en local, parce que le serveur Python ne renvoie pas `404.html` ; sur GitHub Pages, ce repli fonctionne.

Avant de publier, lancer :

```
node .github/scripts/check.mjs
```

Publier : un commit sur `main`. GitHub Pages met le site à jour en une ou deux minutes.

Le hook local `.githooks/pre-commit` lance les mêmes vérifications avant chaque commit. Pour l'activer : `git config core.hooksPath .githooks`.
