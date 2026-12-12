/** Étape 4 (dimanche 13 décembre 2026) : poules, ordre des matchs, arbitrage et tableau final.
 * Contenu publié tel que validé par l'organisation. Aucune note interne. */

export const ETAPE4 = {
  title: "Étape 4",
  dateLabel: "dimanche 13 décembre 2026",
  place: "Plage du Coin, Le Carbet",
  courts: { M: "1, 2 et 3", F: "4, 5 et 6" },
  pools: {"M":{"A":[[1,"Louis Durand / Tao Blanc"],[4,"Pierre Laturaze / Brice Hardy-Dessources"],[7,"Kevin Modeste / Cyril Bod"],[10,"Cyril Brias / Léo-Paul Rocher"]],"B":[[2,"Victor Hoaher / Alexandre Denis"],[5,"Mike Privat / Antoine Lhopitallier"],[8,"Lucas Colibeau / Simon Berard"],[11,"David Lefaivre / Klau-hann Biron"]],"C":[[3,"Augustin Chevalet / Nagui Deloy"],[6,"Anthony Agat / Noah Choux"],[9,"Maël Bingue / Ylann Bingue"],[12,"Jean-christophe Bulot / Manuel Garcon"]]},"F":{"A":[[1,"Antonella Valurta / Jennifer Brunel"],[4,"Mélissa Copaver / Angèle Perrot"],[7,"Karolina Nema / Nina Comolet"],[10,"Morgane Brunet / Stephanie Trefle"]],"B":[[2,"Camille Garcy / Amélie Homo Martin"],[5,"Christine Alamelou / Sabrina Filomin"],[8,"Leana Le Roux / Melissa Mence Pellen"],[11,"Claire Le Roux / Lili Le Roux"]],"C":[[3,"Clémentine Cornaud / Carole Choux"],[6,"Cristelle-Katia Choux / Sarah Frydman"],[9,"Nina Pelletier / Véronique Becrit"],[12,"Maeva Antiste / Emilie Henocq"]]}},
  short: {"M":{"A":["Durand","Laturaze","Modeste","Brias"],"B":["Hoaher","Privat","Colibeau","Lefaivre"],"C":["Chevalet","Agat","Bingue","Bulot"]},"F":{"A":["Valurta","Copaver","Nema","Brunet"],"B":["Garcy","Alamelou","Le Roux / Mence","Le Roux / Le Roux"],"C":["Cornaud","Choux C.-K.","Pelletier","Antiste"]}},
  order: [["A","B","C"],["C","D","A"],["A","C","D"],["B","D","C"],["A","D","B"],["B","C","A"]],
};

/** Tableau final à double élimination (12 équipes, les places 1 à 4 exemptées du premier tour).
 * a et b : "p5" = place 5 issue des poules, "g3" = gagnant du match 3, "l3" = perdant du match 3. */
const p = (n) => ({ k: "p", n }), g = (n) => ({ k: "g", n }), l = (n) => ({ k: "l", n });
export const BRACKET = [
  { id: "M1", time: "11h30", a: p(8), b: p(9) },
  { id: "M2", time: "11h30", a: p(5), b: p(12) },
  { id: "M3", time: "11h30", a: p(11), b: p(6) },
  { id: "M4", time: "12h", a: p(7), b: p(10) },
  { id: "M5", time: "12h", a: p(1), b: g(1) },
  { id: "M6", time: "12h", a: p(4), b: g(2) },
  { id: "M7", time: "12h30", a: p(3), b: g(3) },
  { id: "M8", time: "12h30", a: p(2), b: g(4) },
  { id: "M9", time: "12h30", a: l(1), b: l(6) },
  { id: "M10", time: "13h", a: l(2), b: l(5) },
  { id: "M11", time: "13h", a: l(3), b: l(8) },
  { id: "M12", time: "13h", a: l(4), b: l(7) },
  { id: "M13", time: "13h30", a: g(9), b: g(10) },
  { id: "M14", time: "13h30", a: g(5), b: g(6) },
  { id: "M15", time: "13h30", a: g(11), b: g(12) },
  { id: "M16", time: "14h", a: g(7), b: g(8) },
  { id: "M17", time: "14h30", a: g(13), b: l(16) },
  { id: "M18", time: "14h30", a: g(15), b: l(14) },
  { id: "M19", time: "15h", a: g(14), b: g(18), label: "Demi-finale" },
  { id: "M20", time: "15h", a: g(16), b: g(17), label: "Demi-finale" },
  { id: "Finale", time: "16h", a: g(19), b: g(20), label: "Finale" },
  { id: "Petite finale", time: "16h", a: l(19), b: l(20), label: "Petite finale" },
];

function slot(x) {
  if (x.k === "p") return `<span class="e4-slot p">Place ${x.n}</span>`;
  if (x.k === "g") return `<span class="e4-slot g">Gagnant M${x.n}</span>`;
  return `<span class="e4-slot l">Perdant M${x.n}</span>`;
}

function poolCard(esc, div, pool) {
  const teams = ETAPE4.pools[div][pool];
  const sh = ETAPE4.short[div][pool];
  const L = "ABCD";
  const cls = pool === "B" ? "pb" : pool === "C" ? "pc" : "";
  const matches = ETAPE4.order.map(([a, b, r], i) => {
    const ia = L.indexOf(a), ib = L.indexOf(b), ir = L.indexOf(r);
    return `<div class="pm">
      <div class="pm-top"><span class="muted">Match ${i + 1} · arbitrage : <b>${r}</b> ${esc(sh[ir])}</span></div>
      <div class="pm-body"><span class="tn"><b>${a}</b> ${esc(sh[ia])}</span><span class="sets"><b class="score-read">–</b></span><span class="tn r">${esc(sh[ib])} <b>${b}</b></span></div>
    </div>`;
  }).join("");
  return `<section class="card pool e4-pool ${cls}">
    <div class="pool-head"><h2>Poule ${pool}</h2><span class="muted small">4 équipes · 6 matchs</span></div>
    <ul class="e4-teams">${teams.map(([n, name], i) => `<li><span class="num-badge">${L[i]}</span><span class="nm">${esc(name)}</span><span class="rk">n° ${n}</span></li>`).join("")}</ul>
    <h3>Ordre des matchs et arbitrage</h3>
    ${matches}
  </section>`;
}

function bracketSection(esc) {
  const groups = [];
  BRACKET.forEach((m) => {
    let g = groups[groups.length - 1];
    if (!g || g.time !== m.time) { g = { time: m.time, list: [] }; groups.push(g); }
    g.list.push(m);
  });
  const rows = groups.map((g) => `<div class="e4-row">
      <div class="e4-time">${esc(g.time)}</div>
      <div class="e4-cards">${g.list.map((m) => {
        const fin = m.label === "Finale" || m.label === "Petite finale";
        const cls = fin ? "fin" : (m.label ? "semi" : "");
        const badge = fin ? m.label : m.id;
        const extra = !fin && m.label ? m.label : "";
        return `<div class="e4-match ${cls}"><div class="mh"><span class="mid">${esc(badge)}</span>${esc(extra)}</div>
          <div class="vs">${slot(m.a)}${slot(m.b)}</div></div>`;
      }).join("")}</div>
    </div>`).join("");
  return `<h2 class="e4-h">Tableau final</h2>
  <section class="card">
    <p>Double élimination à 12 équipes. Les places 1 à 12 viennent du classement à l'issue des poules. Les places 1 à 4 sont exemptées du premier tour (M1 à M4). Mêmes matchs et mêmes horaires pour les féminines et les masculins.</p>
    <div class="e4-legend"><span class="e4-slot p">Place n : rang issu des poules</span><span class="e4-slot g">Gagnant Mx : vainqueur du match x</span><span class="e4-slot l">Perdant Mx : perdant du match x</span></div>
    <div class="e4-rows">${rows}</div>
  </section>`;
}

/** Contenu de la page /etape-4 pour un tableau (F ou M). */
export function renderEtape4Main(esc, div) {
  const pools = ["A", "B", "C"].map((k) => poolCard(esc, div, k)).join("");
  const nom = div === "F" ? "Féminin" : "Masculin";
  return `<div class="card e4-hero">
    <span class="kicker">${esc(ETAPE4.dateLabel)}</span>
    <h2>${esc(ETAPE4.title)} · ${nom}</h2>
    <p>${esc(ETAPE4.place)}</p>
    <div class="e4-chips"><span class="e4-chip">Terrains ${esc(ETAPE4.courts[div])}</span><span class="e4-chip">3 poules de 4 équipes</span><span class="e4-chip">Poules : 1 set de 21 points</span></div>
    <p class="e4-live"><a class="b sm" href="/live/etape-4">Suivre les scores en direct</a></p>
    <p class="e4-rules">Victoire = 2 pts, défaite = 1 pt, forfait = 0. Égalité de points : ratio de points, puis confrontation directe. L'arbitre est une équipe de la même poule. Le numéro de chaque équipe est son rang fixé par l'organisation pour l'étape 4.</p>
  </div>
  <h2 class="e4-h">Poules</h2>
  <div class="e4-pools">${pools}</div>
  ${bracketSection(esc)}`;
}

/** Tableau final seul, pour l'onglet Tableau du direct de l'étape 4. */
export function renderEtape4Bracket(esc) {
  return bracketSection(esc) + '<p class="muted small"><a href="/etape-4">Voir la page de l\'étape (poules, matchs, tableau)</a></p>';
}
