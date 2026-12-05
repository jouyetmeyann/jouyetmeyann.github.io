/** Barème et calcul du classement général LMBV — uniquement d'après les documents officiels. */

export const BAREME_SOURCE =
  "Classement général après 2 étapes, seniors féminines : « Barème appliqué (pts) : 1re 150 ; 2e 135 ; 3e 120 ; 4e 105 ; 5e-6e 90 ; 7e-8e 75 ; 9e-10e 60. » " +
  "Sur les classements d'étape masculins, les 9e à 12e reçoivent aussi 60 pts (l'étape 2 féminine n'avait que 10 paires, d'où « 9e-10e »). " +
  "La 13e place à 45 pts est lue sur le classement de la 3e étape masculine. Au-delà, le barème n'est pas documenté.";

/** Tranches officielles ou observées. `source` : officiel | observe | propose. */
export const BAREME_BANDS = [
  { from: 1, to: 1, points: 150, source: "officiel" },
  { from: 2, to: 2, points: 135, source: "officiel" },
  { from: 3, to: 3, points: 120, source: "officiel" },
  { from: 4, to: 4, points: 105, source: "officiel" },
  { from: 5, to: 6, points: 90, source: "officiel" },
  { from: 7, to: 8, points: 75, source: "officiel" },
  { from: 9, to: 12, points: 60, source: "officiel" },
  { from: 13, to: 16, points: 45, source: "observe" },
];

/** Places 17+ : non documentées. Prolongement de la descente de 15 pts par tranche de 4, modifiable dans les Modalités. */
export const BAREME_EXTRA_DEFAULT = [
  { from: 17, to: 20, points: 30, source: "propose" },
  { from: 21, to: 24, points: 15, source: "propose" },
];

export function defaultBareme() {
  return [...BAREME_BANDS, ...BAREME_EXTRA_DEFAULT];
}

export function pointsForPlace(place, bands = defaultBareme()) {
  const p = Number(place);
  if (!Number.isFinite(p) || p < 1) return 0;
  const hit = (bands || defaultBareme()).find((b) => p >= b.from && p <= b.to);
  return hit ? Number(hit.points) || 0 : 0;
}

const ALIASES = {
  "HOAHER VICTOR": "HOARHER VICTOR",
  "HOAHER VICTORE": "HOARHER VICTOR",
  "HOARHER VICTORE": "HOARHER VICTOR",
};

export function foldName(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export function canonPlayer(name) {
  const f = foldName(name);
  const aliased = ALIASES[f] || f;
  // Ordre prénom/nom indifférent (« HONRUBIA Jennifer » = « Jennifer HONRUBIA »).
  return aliased.split(" ").filter(Boolean).sort().join(" ");
}

export function pairKey(p1, p2) {
  return [canonPlayer(p1), canonPlayer(p2)].sort().join("|");
}

export function parseCell(v) {
  if (v == null || v === "") return { points: 0, half: false, forfeit: false, raw: "" };
  const s = String(v).trim();
  if (/^F\b/i.test(s)) return { points: 0, half: false, forfeit: true, raw: s };
  const half = s.includes("*");
  const num = s.replace(/\*/g, "").replace(/\s/g, "").replace(",", ".");
  const points = Number(num);
  return { points: Number.isFinite(points) ? points : 0, half, forfeit: false, raw: s };
}

export function formatPoints(n) {
  const x = Number(n) || 0;
  if (Number.isInteger(x)) return String(x);
  return String(Math.round(x * 10) / 10).replace(".", ",");
}

export function formatCell(points, { half = false, forfeit = false } = {}) {
  if (forfeit) return "F (0)";
  const s = formatPoints(points);
  return half ? `${s}*` : s;
}

export function rowTotal(cells) {
  return (cells || []).reduce((s, c) => s + parseCell(c).points, 0);
}

export function formatRank(place, div, tied) {
  const d = div === "F" ? "F" : "M";
  if (place === 1) return d === "F" ? "1re" : "1er";
  if (tied) return `${place}e ex.`;
  return `${place}e`;
}

/** Classe les lignes par total décroissant. Ex aequo : même rang, on saute le suivant (comme sur les PDF). */
export function assignRanks(rows, div) {
  const sorted = [...rows].sort((a, b) => {
    const dt = (b.total ?? rowTotal(b.cells)) - (a.total ?? rowTotal(a.cells));
    if (dt) return dt;
    return pairKey(a.p1, a.p2).localeCompare(pairKey(b.p1, b.p2));
  });
  let i = 0;
  while (i < sorted.length) {
    const t = sorted[i].total ?? rowTotal(sorted[i].cells);
    let j = i + 1;
    while (j < sorted.length && (sorted[j].total ?? rowTotal(sorted[j].cells)) === t) j++;
    const place = i + 1;
    const tied = j - i > 1;
    for (let k = i; k < j; k++) {
      sorted[k].rank = formatRank(place, div, tied);
      sorted[k].total = t;
    }
    i = j;
  }
  return sorted;
}

export function stripTotal(cells) {
  if (!cells || !cells.length) return [];
  return cells.slice();
}

/**
 * Historique des points d'étape par joueuse/joueur, à partir des classements d'étape (points pleins).
 * history[etapeIndex][canonName] = { points, partner, p1, p2, forfeit }
 */
export function buildPlayerHistory(etapeResultsByIndex) {
  const history = {};
  for (const [idx, rows] of Object.entries(etapeResultsByIndex || {})) {
    const i = Number(idx);
    const map = {};
    for (const e of rows || []) {
      const pts = e.forfeit ? 0 : Number(e.points) || parseCell((e.cells && e.cells[0]) ?? e.points).points;
      const rec = { points: pts, partner: null, p1: e.p1, p2: e.p2, forfeit: !!e.forfeit };
      map[canonPlayer(e.p1)] = { ...rec, partner: canonPlayer(e.p2) };
      map[canonPlayer(e.p2)] = { ...rec, partner: canonPlayer(e.p1) };
    }
    history[i] = map;
  }
  return history;
}

export function etapeRowsFromFinalRanking(fr, teams, { bareme, getNames } = {}) {
  const bands = bareme || defaultBareme();
  const namesOf = getNames || ((team) => {
    if (!team) return { p1: "—", p2: "—" };
    if (team.playerAName || team.playerBName) return { p1: team.playerAName || "—", p2: team.playerBName || "—" };
    const parts = String(team.name || "").split(/\s*\/\s*/);
    return { p1: (parts[0] || "—").trim(), p2: (parts[1] || "—").trim() };
  });
  return (fr.rows || []).map((r, i) => {
    const place = r.place != null ? r.place : i + 1;
    const team = teams && (teams[r.id] || Object.values(teams).find((t) => t.id === r.id));
    const { p1, p2 } = namesOf(team || { name: r.name });
    const forfeit = r.forfeitAll || r.played === 0;
    return {
      rank: formatRank(place, "M", false).replace("1er", place === 1 ? "1er" : `${place}e`),
      place,
      p1,
      p2,
      points: forfeit ? 0 : pointsForPlace(place, bands),
      forfeit,
      teamId: r.id,
      teamName: r.name,
    };
  });
}

/**
 * Ajoute une étape au classement général (par paire).
 * Règle officielle : « Demi-points reportés lorsqu'un joueur dispute une étape avec un autre partenaire. »
 * - La paire qui joue ensemble reçoit les points pleins.
 * - Toute autre ligne déjà au général qui contient l'un des deux reçoit la moitié de ses points (*).
 * - Une nouvelle paire est créée ; les colonnes des étapes précédentes reçoivent, s'ils sont connus,
 *   la somme des demi-points de chaque membre (style du général féminin après 3 étapes).
 * L'organisateur peut retirer une ligne ou corriger une cellule avant publication.
 */
export function applyEtapeToGeneral({
  generalRows,
  etapeRows,
  etapeIndex,
  nEtapes,
  history,
  retrospective = "any",
}) {
  const n = Math.max(nEtapes || etapeIndex + 1, etapeIndex + 1);
  const rows = (generalRows || []).map((r) => {
    const prev = (r.cells || []).slice();
    // drop trailing total if present (one more cell than etape columns historically)
    // callers pass cells without total
    const cells = Array.from({ length: n }, (_, i) => (prev[i] != null && prev[i] !== "" ? prev[i] : "0"));
    return { p1: r.p1, p2: r.p2, cells, notes: r.notes, kept: r.kept !== false, id: r.id };
  });
  const byKey = new Map(rows.map((r) => [pairKey(r.p1, r.p2), r]));

  const played = {};
  for (const e of etapeRows || []) {
    const pts = e.forfeit ? 0 : Number(e.points) || 0;
    const rec = { points: pts, p1: e.p1, p2: e.p2, forfeit: !!e.forfeit };
    played[canonPlayer(e.p1)] = { ...rec, partner: canonPlayer(e.p2) };
    played[canonPlayer(e.p2)] = { ...rec, partner: canonPlayer(e.p1) };
  }

  for (const e of etapeRows || []) {
    const k = pairKey(e.p1, e.p2);
    let row = byKey.get(k);
    if (!row) {
      row = {
        p1: e.p1,
        p2: e.p2,
        cells: Array.from({ length: n }, () => "0"),
        kept: true,
        _new: true,
      };
      if (history) fillRetrospective(row, history, etapeIndex, retrospective);
      rows.push(row);
      byKey.set(k, row);
    }
    row.cells[etapeIndex] = e.forfeit ? "F (0)" : formatCell(e.points, { half: false });
  }

  for (const row of rows) {
    const k = pairKey(row.p1, row.p2);
    const a = canonPlayer(row.p1);
    const b = canonPlayer(row.p2);
    const pa = played[a];
    const pb = played[b];
    if (pa && pb && pairKey(pa.p1, pa.p2) === k) continue;
    let half = 0;
    let any = false;
    let forfeitOnly = false;
    if (pa) {
      any = true;
      half += pa.points / 2;
      if (pa.forfeit && pa.points === 0) forfeitOnly = true;
    }
    if (pb) {
      any = true;
      half += pb.points / 2;
      if (pb.forfeit && pb.points === 0) forfeitOnly = forfeitOnly || !pa;
    }
    if (any && half > 0) row.cells[etapeIndex] = formatCell(half, { half: true });
    else if (!any) {
      if (row.cells[etapeIndex] == null || row.cells[etapeIndex] === "") row.cells[etapeIndex] = "0";
    } else if (forfeitOnly && half === 0 && !row._new) {
      // existing pair, member forfeit: keep 0 (F is on the pair that forfeited)
      row.cells[etapeIndex] = "0";
    }
  }

  return rows.map((r) => ({
    ...r,
    total: rowTotal(r.cells),
  }));
}

function fillRetrospective(row, history, etapeIndex, mode) {
  for (let i = 0; i < etapeIndex; i++) {
    const map = history[i] || history[String(i)] || {};
    const a = map[canonPlayer(row.p1)];
    const b = map[canonPlayer(row.p2)];
    if (a && b && pairKey(a.p1, a.p2) === pairKey(row.p1, row.p2)) {
      row.cells[i] = a.forfeit ? "F (0)" : formatCell(a.points, { half: false });
      continue;
    }
    const ha = a ? a.points / 2 : 0;
    const hb = b ? b.points / 2 : 0;
    const both = !!(a && b);
    const any = !!(a || b);
    if (mode === "both" && !both) {
      row.cells[i] = "0";
    } else if ((mode === "any" || mode === "both") && (mode === "any" ? any : both) && ha + hb > 0) {
      row.cells[i] = formatCell(ha + hb, { half: true });
    } else {
      row.cells[i] = "0";
    }
  }
}

export function finalizeGeneralDoc({
  rows,
  div,
  nEtapes,
  title,
  subtitle,
  dateLabel,
  place,
  intro,
  notes,
  file,
  id,
}) {
  const ranked = assignRanks((rows || []).filter((r) => r.kept !== false), div);
  const etapeCols = Array.from({ length: nEtapes }, (_, i) => `ÉT. ${i + 1}`);
  const who = div === "F" ? ["JOUEUSE 1", "JOUEUSE 2"] : ["JOUEUR 1", "JOUEUR 2"];
  return {
    id: id || (div === "F" ? "general-f" : "general-m"),
    kind: "general",
    current: true,
    etapes: nEtapes,
    editionLabel: `Après ${nEtapes} étape${nEtapes > 1 ? "s" : ""}`,
    div,
    section: "general",
    title: title || `Classement général après ${nEtapes} étape${nEtapes > 1 ? "s" : ""}`,
    subtitle: subtitle || (div === "F" ? "Seniors féminines" : "Seniors masculins"),
    dateLabel: dateLabel || "",
    place: place || "",
    intro: intro || "Report de demi-points en cas de changement de partenaire",
    notes: notes || [
      "* Demi-points reportés lorsqu’un joueur dispute une étape avec un autre partenaire.",
      "0 : aucun point attribué. Classement ex aequo sans départage.",
    ],
    footer: "LIGUE MARTINIQUAISE DE VOLLEY-BALL | COMMISSION OUTDOOR",
    columns: ["RANG", ...who, ...etapeCols, "TOTAL"],
    file: file || null,
    computed: true,
    rows: ranked.map((r) => ({
      rank: r.rank,
      p1: r.p1,
      p2: r.p2,
      cells: [...r.cells.slice(0, nEtapes), formatPoints(r.total ?? rowTotal(r.cells))],
    })),
  };
}

export function cellsWithoutTotal(row) {
  const cells = (row.cells || []).slice();
  if (!cells.length) return [];
  // official general rows store [e1, e2, ..., total]
  return cells.slice(0, -1);
}

/** Compare deux tableaux généraux (même paires, mêmes totaux). */
export function compareGenerals(expected, got) {
  const exp = new Map((expected || []).map((r) => [pairKey(r.p1, r.p2), r]));
  const gotM = new Map((got || []).map((r) => [pairKey(r.p1, r.p2), r]));
  const mismatches = [];
  for (const [k, r] of exp) {
    const g = gotM.get(k);
    if (!g) {
      mismatches.push({ type: "missing", pair: `${r.p1} / ${r.p2}`, expected: r });
      continue;
    }
    const eTot = r.total ?? parseCell((r.cells || []).slice(-1)[0]).points;
    const gTot = g.total ?? parseCell((g.cells || []).slice(-1)[0]).points;
    const eCells = cellsWithoutTotal(r).map((c) => parseCell(c).points);
    const gCells = (g.cells || []).map((c) => parseCell(c).points);
    const cellDiff = eCells.some((v, i) => Math.abs(v - (gCells[i] || 0)) > 0.05);
    if (Math.abs(eTot - gTot) > 0.05 || cellDiff) {
      mismatches.push({
        type: "values",
        pair: `${r.p1} / ${r.p2}`,
        expectedCells: r.cells,
        gotCells: g.cells,
        expectedTotal: eTot,
        gotTotal: gTot,
      });
    }
  }
  for (const [k, g] of gotM) {
    if (!exp.has(k)) mismatches.push({ type: "extra", pair: `${g.p1} / ${g.p2}`, got: g });
  }
  return { ok: mismatches.length === 0, mismatches };
}
