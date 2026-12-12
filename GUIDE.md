# Guide du site LMBV

Ce guide explique comment faire évoluer le site https://jouyetmeyann.github.io/ toi-même ou avec un outil gratuit, sans passer par ATLAS.

Le dépôt s'appelle `jouyetmeyann/jouyetmeyann.github.io`. Tout ce qui est enregistré sur la branche `main` est publié automatiquement.

## Les pages du site

- Accueil : https://jouyetmeyann.github.io/
- Étape 4, poules et tableau : https://jouyetmeyann.github.io/etape-4
- Direct de l'étape 4 : https://jouyetmeyann.github.io/live/etape-4
- Espace organisateur : https://jouyetmeyann.github.io/orga

## À quoi sert chaque fichier

| Fichier | Ce qu'il contient |
| --- | --- |
| `index.html` et `404.html` | La coquille de la page. Tout le reste est affiché par `app.js`. `404.html` permet d'ouvrir directement une adresse comme `/etape-4`. |
| `app.js` | Le cœur du site : les pages, les menus, l'espace organisateur, la saisie des scores et l'envoi vers le direct. |
| `core.mjs` | Les règles de calcul du tournoi : poules, classement, tableaux, forfaits. |
| `etape4.mjs` | Le contenu publié de l'étape 4 : poules, ordre des matchs, arbitrage, et le tableau final à 12 équipes. |
| `e4bracket.mjs` | Le tableau final de l'étape 4 qui se remplit seul d'après les poules et les résultats. |
| `conducteur.mjs` | Les terrains, la file des matchs, le lancement d'un match et les alertes quand un terrain se libère. |
| `plan-site.mjs` | Le plan de la plage et la répartition des terrains : 1, 2 et 3 pour les hommes, 4, 5 et 6 pour les femmes. |
| `plan-site-img.mjs` | L'image du plan. |
| `estime.mjs` | Les horaires prévus et les heures estimées pendant la journée. |
| `louis-brackets.mjs` | Les tableaux recopiés des feuilles de Louis. |
| `classements-data.mjs` | Les classements officiels, le calendrier, le règlement et la charte. |
| `classement-general.mjs` | Le barème et le calcul du classement général. |
| `stats-data.mjs` | Les statistiques et les fiches des joueurs. |
| `joueurs-seed.mjs` | La liste officielle des joueurs et des joueuses. |
| `live-config.mjs` | L'adresse du serveur du direct. |
| `sw.js` | Permet d'ouvrir le site même quand le réseau coupe sur la plage. |
| `style.css` | Les couleurs, les tailles et la mise en page. |
| `agenda/` | Les fichiers à ajouter à un agenda de téléphone. |

## Comment marche le direct

Le site lui-même est hébergé par GitHub Pages, qui ne sait pas enregistrer de scores. Les scores sont donc gardés par un petit serveur gratuit chez Cloudflare (un « Worker »), dont l'adresse est écrite dans `live-config.mjs`.

Chaque étape a son document sur ce serveur. Celui de l'étape 4 s'appelle `etape-4`. Le public le lit sur `/live/etape-4`, et la page se met à jour toute seule.

Pour saisir un score, l'organisateur ouvre `/orga` et entre une fois le code organisateur. Le navigateur le garde ensuite. Ce code ne doit jamais être écrit dans le dépôt, dans un message, dans un document ou dans une demande faite à un outil d'IA. Le serveur le vérifie de son côté.

Sur le direct de l'étape 4, le public voit les matchs en cours, les matchs à venir, les derniers résultats et les terrains libres. Quand les poules d'un genre sont finies, le tableau final se remplit tout seul avec le classement des poules : victoires, puis ratio de points, puis confrontation directe. La case forfait existe pour les poules et pour le tableau.

## Les terrains

Les hommes jouent sur les terrains 1, 2 et 3. Les femmes jouent sur les terrains 4, 5 et 6. Le terrain 7 est optionnel : l'organisateur l'active avec la case « Activer le terrain 7 » dans les réglages des terrains, et il peut alors servir aux deux catégories.

Si vous devez vous réorganiser, par exemple faire jouer des femmes sur le terrain 1, l'organisateur utilise « Autre terrain » pour lancer le match sur un terrain libre de l'autre catégorie.

Pour l'étape 4, la finale hommes est prévue sur le terrain 1 et sa petite finale sur le 2 ; la finale femmes sur le 4 et sa petite finale sur le 5.

La répartition par défaut est écrite dans `plan-site.mjs` (`DEFAULT_COURT_GENDER`). Les finales de l'étape 4 sont réglées dans `conducteur.mjs` (`E4_FINAL_COURTS`).

## Modifier un texte, un horaire ou une équipe

Avant de modifier, cherche le texte exact dans le dépôt. Sur GitHub, la touche « t » ouvre la recherche de fichiers.

- Un texte de la page de l'étape 4 (date, lieu, terrains annoncés) est dans `etape4.mjs`, au début de `ETAPE4`.
- Une équipe d'une poule de l'étape 4 est dans `etape4.mjs`, dans `pools`. Le nom court affiché dans les matchs est dans `short`, au même rang. Si tu corriges un nom, corrige les deux.
- Un horaire du tableau final de l'étape 4 est dans `etape4.mjs`, dans la liste `BRACKET` (`time`).
- Le format du tableau final (qui rencontre qui) est aussi dans `BRACKET`. `p5` veut dire « place 5 issue des poules », `g3` « gagnant du match 3 », `l3` « perdant du match 3 ». Une modification ici change tout le tableau, donc vérifie-la en local.
- Les horaires prévus des autres étapes viennent des feuilles de Louis (`louis-brackets.mjs`) et de `estime.mjs`. L'organisateur peut aussi les modifier dans l'espace organisateur, rubrique « Horaires prévus ».
- Les classements officiels et le calendrier sont dans `classements-data.mjs`.
- Les autres textes des pages sont surtout dans `app.js`.

Les scores du jour ne se modifient pas dans le code : ils se saisissent dans le direct, en mode organisateur.

## Modifier sur GitHub, sans rien installer

1. Ouvre https://github.com/jouyetmeyann/jouyetmeyann.github.io
2. Appuie sur la touche « . » (point). L'éditeur de GitHub s'ouvre dans le navigateur.
3. Ouvre le fichier à modifier et fais le changement.
4. Clique sur « Commit » ou l'icône de validation, écris un court message, et valide sur `main`.
5. Attends une ou deux minutes, puis recharge le site.

## Utiliser un outil d'IA gratuit

Gemini CLI (Google) et GitHub Copilot ont une offre gratuite. Les deux lisent `AGENTS.md`, qui leur donne les règles du site. Tu peux leur demander par exemple : « Dans etape4.mjs, remplace l'horaire de M4 par 12h15 ».

Ne colle jamais le code organisateur dans un de ces outils.

Gemini CLI s'installe avec `npm install -g @google/gemini-cli`. Au premier lancement de `gemini`, choisis « Sign in with Google » et connecte-toi avec ton compte Google dans le navigateur. Autre possibilité : créer une clé gratuite sur https://aistudio.google.com/apikey et la mettre dans la variable `GEMINI_API_KEY`.

Copilot s'active sur ton compte GitHub (offre Copilot Free). Dans l'éditeur ouvert avec « . », il propose des modifications ; sur github.com, le chat Copilot peut aussi travailler sur le dépôt.

## Tester en local

Sur un ordinateur avec le dépôt copié :

```
python3 -m http.server 8000
```

Ouvre ensuite http://localhost:8000/ et navigue avec les liens du site. Si tu recharges directement une adresse comme `/etape-4`, le serveur local affiche une erreur 404 ; en ligne, GitHub Pages l'affiche correctement.

Pour lancer les vérifications :

```
node .github/scripts/check.mjs
```

Elles contrôlent la syntaxe des fichiers JavaScript, l'absence de tiret cadratin dans le texte des pages, les liens internes vers des fichiers, et l'absence du code organisateur.

## Publier

Un commit sur `main` suffit. Le workflow « pages » publie le site, et le workflow « check » lance les vérifications. Leur résultat est visible dans l'onglet « Actions » du dépôt. Si « check » est en rouge, ouvre-le pour lire l'erreur.

En ligne de commande :

```
git pull --rebase
git add .
git commit -m "Décris le changement"
git push
```

Pour bloquer un commit qui ne passe pas les vérifications, active une fois le hook :

```
git config core.hooksPath .githooks
```

## Règles de style

- Tout est en français.
- Jamais de tiret cadratin, le tiret long. Utilise une virgule, deux-points ou des parenthèses.
- Pas de formules typées IA : pas de « crucial », « essentiel », « constitue », pas de « En résumé », pas d'émojis, pas de gras partout.
- Rien d'inventé : noms, scores et classements viennent des documents officiels ou de l'organisation.
- Le code organisateur n'apparaît nulle part.
