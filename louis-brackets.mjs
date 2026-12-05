/** Tableaux à double élimination de Louis — libellés tels qu'écrits, replis documentés. */

export const LOUIS_FLAGS = {
  "M19A-circular": "M19 case A est écrite « GM19 » (circulaire). Repli utilisé pour le flux : GM15.",
  "PM18-17-split": "« PM18/17 » est écrit dans M19 et M20. Repli : PM18 en M19, PM17 en M20 (croisement).",
  "demies-H-empty": "Demies M21/M22 sans cases inscrites. Repli : M21 = GM17 vs GM20, M22 = GM18 vs GM19 (croisement 17-18-19-20).",
  "finales-H-empty": "Finale et petite finale sans cases. Repli : finale = GM21 vs GM22, petite = PM21 vs PM22.",
  "M14B-GM8": "M14 case B est écrite « GM8 », déjà en M20. Repli pour le flux : GM10 (gagnant de M10 sinon orphelin).",
  "M18-GM17-18": "M18 est écrit GM17/GM18 (même plage que M17). Repli d'après les flèches : GM15 vs GM16.",
  "M21-F-conflict": "M21 est écrit GM16 vs PM15 (GM16 déjà utilisé si M18 = GM15/GM16). Repli : GM17 vs PM19.",
  "M22-F-PM21": "M22 est écrit GM19 vs PM21 (PM21 à la même heure que M21). Repli : GM18 vs PM20.",
  "demies-F-typo": "Note « croisement 19-20-20-21 » lue comme 19-20-21-22. Repli : M23 = GM19 vs GM22, M24 = GM20 vs GM21. Horaire 15H (non inscrit).",
  "M10-ref-GM1": "Arbitre écrit GM1 sous M10, mais GM1 joue M12 au même créneau 13H00. Libellé conservé ; l'organisateur choisit l'arbitre.",
  "M14-ref-GM7ou8": "Arbitre écrit « GM7 ou 8 » : l'organisateur choisit.",
  "PM15-double-ref": "PM15 est inscrit arbitre de M18 et de M20 (14H00 puis 14H30). Conservé, à confirmer.",
};

const seed = (n) => ({ kind: "seed", n, written: `(${n})` });
const gm = (n) => ({ kind: "gm", n, written: `GM${n}` });
const pm = (n) => ({ kind: "pm", n, written: `PM${n}` });
const empty = (written = "") => ({ kind: "empty", written });

function M(id, time, a, b, ref, extra = {}) {
  return { id, time, a, b, ref, terrain: "", ...extra };
}

/** Hommes : 13 équipes, exempts (1)(2)(3). Finale = M23, petite = M24 (non numérotées sur la feuille). */
const MEN_MATCHES = [
  M(1, "11H30", seed(5), seed(12), { kind: "pool", n: 1, written: "poule 1" }, { side: "wb", poolFrom: 1 }),
  M(2, "11H30", seed(13), seed(4), { kind: "pool", n: 2, written: "poule 2" }, { side: "wb", poolFrom: 2 }),
  M(3, "11H30", seed(11), seed(6), { kind: "pool", n: 3, written: "poule 3" }, { side: "wb", poolFrom: 3 }),
  M(4, "12H00", seed(8), seed(9), { kind: "pool", n: 4, written: "poule 4" }, { side: "wb", poolFrom: 4 }),
  M(5, "12H00", seed(7), seed(10), { kind: "pool", n: 5, written: "poule 5" }, { side: "wb", poolFrom: 5 }),
  M(6, "12H00", pm(1), pm(2), { kind: "pm", n: 3, written: "PM3" }, { side: "lb", isolated: true }),
  M(7, "12H30", seed(1), gm(4), { kind: "pm", n: 4, written: "PM4" }, { side: "wb" }),
  M(8, "12H30", gm(1), gm(2), { kind: "pm", n: 6, written: "PM6" }, { side: "wb" }),
  M(9, "12H30", seed(3), gm(3), { kind: "gm", n: 5, written: "GM5" }, { side: "wb" }),
  M(10, "13H00", gm(5), seed(2), { kind: "gm", n: 3, written: "GM3" }, { side: "wb" }),
  M(11, "13H00", pm(5), pm(7), { kind: "gm", n: 7, written: "GM7" }, { side: "lb" }),
  M(12, "13H00", gm(6), pm(9), { kind: "gm", n: 9, written: "GM9" }, { side: "lb" }),
  M(13, "13H30", pm(3), pm(8), { kind: "gm", n: 8, written: "GM8" }, { side: "lb" }),
  M(14, "13H30", pm(4), pm(10), { kind: "gm", n: 10, written: "GM10" }, { side: "lb" }),
  M(15, "14H00", gm(12), gm(11), { kind: "pm", n: 12, written: "PM12" }, { side: "lb" }),
  M(16, "14H00", gm(14), gm(13), { kind: "pm", n: 13, written: "PM13" }, { side: "lb" }),
  M(17, "14H00", gm(7), gm(8), { kind: "pm", n: 14, written: "PM14" }, { side: "wb" }),
  M(18, "14H00", gm(9), gm(10), { kind: "pm", n: 15, written: "PM15" }, { side: "wb", flags: ["PM15-double-ref"] }),
  M(19, "14H30",
    { kind: "gm", n: 19, written: "GM19", fallback: gm(15), flag: "M19A-circular" },
    { kind: "pm-choice", options: [18, 17], written: "PM18/17", fallback: pm(18), flag: "PM18-17-split" },
    { kind: "pm", n: 16, written: "PM16" }, { side: "lb" }),
  M(20, "14H30",
    gm(16),
    { kind: "pm-choice", options: [18, 17], written: "PM18/17", fallback: pm(17), flag: "PM18-17-split" },
    { kind: "pm", n: 15, written: "PM15" }, { side: "lb", flags: ["PM15-double-ref"] }),
  M(21, "15H",
    { kind: "empty", written: "", fallback: gm(17), flag: "demies-H-empty" },
    { kind: "empty", written: "", fallback: gm(20), flag: "demies-H-empty" },
    { kind: "pm-split", options: [19, 20], written: "PM 19/20", fallback: { kind: "pm", n: 19, written: "PM19" } },
    { side: "semi", title: "M21", formatHint: "2 set 21", flags: ["demies-H-empty"] }),
  M(22, "15H",
    { kind: "empty", written: "", fallback: gm(18), flag: "demies-H-empty" },
    { kind: "empty", written: "", fallback: gm(19), flag: "demies-H-empty" },
    { kind: "pm-split", options: [19, 20], written: "PM 19/20", fallback: { kind: "pm", n: 20, written: "PM20" } },
    { side: "semi", title: "M22", formatHint: "2 set 21", flags: ["demies-H-empty"] }),
  M(23, "16h",
    { kind: "empty", written: "", fallback: gm(21), flag: "finales-H-empty" },
    { kind: "empty", written: "", fallback: gm(22), flag: "finales-H-empty" },
    { kind: "none", written: "" },
    { side: "final", title: "Finale", flags: ["finales-H-empty"], flexible: true, terrain: "1" }),
  M(24, "16h",
    { kind: "empty", written: "", fallback: pm(21), flag: "finales-H-empty" },
    { kind: "empty", written: "", fallback: pm(22), flag: "finales-H-empty" },
    { kind: "none", written: "" },
    { side: "petite", title: "Petite finale", flags: ["finales-H-empty"], flexible: true, terrain: "4" }),
];

/** Femmes : 14 équipes, exempts (1)(2). Finale = M25, petite = M26. */
const WOMEN_MATCHES = [
  M(1, "11H30", seed(5), seed(12), { kind: "pool", n: 6, written: "poule 6" }, { side: "wb", poolFrom: 6 }),
  M(2, "11H30", seed(7), seed(10), { kind: "pool", n: 2, written: "poule 2" }, { side: "wb", poolFrom: 2 }),
  M(3, "11H30", seed(13), seed(4), { kind: "pool", n: 3, written: "poule 3" }, { side: "wb", poolFrom: 3 }),
  M(4, "12H00", seed(8), seed(9), { kind: "pool", n: 1, written: "poule 1" }, { side: "wb", poolFrom: 1 }),
  M(5, "12H00", seed(3), seed(14), { kind: "pool", n: 4, written: "poule 4" }, { side: "wb", poolFrom: 4 }),
  M(6, "12H00", seed(11), seed(6), { kind: "pool", n: 5, written: "poule 5" }, { side: "wb", poolFrom: 5 }),
  M(7, "12H30", seed(1), gm(4), { kind: "pm", n: 4, written: "PM4" }, { side: "wb" }),
  M(8, "12H30", gm(2), seed(2), { kind: "pm", n: 2, written: "PM2" }, { side: "wb" }),
  M(9, "12H30", pm(5), pm(6), { kind: "gm", n: 6, written: "GM6" }, { side: "lb", isolated: true }),
  M(10, "13H00", pm(1), pm(3), { kind: "gm", n: 1, written: "GM1", flag: "M10-ref-GM1" }, { side: "lb", isolated: true, flags: ["M10-ref-GM1"] }),
  M(11, "13H00", gm(5), gm(6), { kind: "pm", n: 9, written: "PM9" }, { side: "wb" }),
  M(12, "13H00", gm(1), gm(3), { kind: "pm", n: 7, written: "PM7" }, { side: "wb" }),
  M(13, "13H30", pm(4), pm(8), { kind: "pm", n: 10, written: "PM10" }, { side: "lb" }),
  M(14, "13H30",
    pm(11),
    { kind: "gm", n: 8, written: "GM8", fallback: gm(10), flag: "M14B-GM8" },
    { kind: "gm-or", options: [7, 8], written: "GM7 ou 8", flag: "M14-ref-GM7ou8" },
    { side: "lb", flags: ["M14B-GM8", "M14-ref-GM7ou8"] }),
  M(15, "13H30", gm(9), pm(12), { kind: "gm", n: 12, written: "GM12" }, { side: "lb" }),
  M(16, "13H30", pm(7), pm(2), { kind: "gm", n: 11, written: "GM11" }, { side: "lb" }),
  M(17, "14H00", gm(13), gm(14), { kind: "pm", n: 14, written: "PM14" }, { side: "lb" }),
  M(18, "14H00",
    { kind: "gm", n: 17, written: "GM17", fallback: gm(15), flag: "M18-GM17-18" },
    { kind: "gm", n: 18, written: "GM18", fallback: gm(16), flag: "M18-GM17-18" },
    { kind: "pm", n: 13, written: "PM13" }, { side: "lb", flags: ["M18-GM17-18"] }),
  M(19, "14H00", gm(7), gm(12), { kind: "pm", n: 15, written: "PM15" }, { side: "wb" }),
  M(20, "14H00", gm(11), gm(8), { kind: "pm", n: 16, written: "PM16" }, { side: "wb" }),
  M(21, "14H30",
    { kind: "gm", n: 16, written: "GM16", fallback: gm(17), flag: "M21-F-conflict" },
    { kind: "pm", n: 15, written: "PM15", fallback: pm(19), flag: "M21-F-conflict" },
    { kind: "pm", n: 17, written: "PM17" }, { side: "lb", flags: ["M21-F-conflict"] }),
  M(22, "14H30",
    { kind: "gm", n: 19, written: "GM19", fallback: gm(18), flag: "M22-F-PM21" },
    { kind: "pm", n: 21, written: "PM21", fallback: pm(20), flag: "M22-F-PM21" },
    { kind: "pm", n: 18, written: "PM18" }, { side: "lb", flags: ["M22-F-PM21"] }),
  M(23, "",
    { kind: "empty", written: "", fallback: gm(19), flag: "demies-F-typo" },
    { kind: "empty", written: "", fallback: gm(22), flag: "demies-F-typo" },
    { kind: "pm", n: 21, written: "PM21" },
    { side: "semi", title: "M23", flags: ["demies-F-typo"] }),
  M(24, "",
    { kind: "empty", written: "", fallback: gm(20), flag: "demies-F-typo" },
    { kind: "empty", written: "", fallback: gm(21), flag: "demies-F-typo" },
    { kind: "pm", n: 22, written: "PM22" },
    { side: "semi", title: "M24", flags: ["demies-F-typo"] }),
  M(25, "16h",
    { kind: "empty", written: "", fallback: gm(23) },
    { kind: "empty", written: "", fallback: gm(24) },
    { kind: "none", written: "" },
    { side: "final", title: "Finale", flexible: true, terrain: "1" }),
  M(26, "16h",
    { kind: "empty", written: "", fallback: pm(23) },
    { kind: "empty", written: "", fallback: pm(24) },
    { kind: "none", written: "" },
    { side: "petite", title: "Petite finale", flexible: true, terrain: "4" }),
];

export const MEN_SCHEDULE = [
  ["11H30", "1 – 2 – 3"],
  ["12H00", "4 – 5 – 6"],
  ["12H30", "7 – 8 – 9"],
  ["13H00", "10 – 11 – 12"],
  ["13H30", "13 – 14 – 15"],
  ["14H00", "16 – 17 – 18"],
  ["14H30", "19 – 20"],
  ["15H", "21 – 22"],
  ["16h", "Finale et petite finale"],
];

export const WOMEN_SCHEDULE = [
  ["11H30", "1 – 2 – 3"],
  ["12H00", "4 – 5 – 6"],
  ["12H30", "7 – 8 – 9"],
  ["13H00", "10 – 11 – 12"],
  ["13H30", "13 – 14 – 15 – 16"],
  ["14H00", "17 – 18 – 19 – 20"],
  ["14H30", "21 – 22"],
  ["16h", "Finale et petite finale"],
];

export const WOMEN_NOTE =
  "Possible retrait de 1 ou 2 terrains féminins ou laissé pour que les gens jouent, à 14H30. (Rappel du jour J, sans règle automatique.)";
export const WOMEN_DEMIES_NOTE =
  "Les demies M23 et M24 n’ont pas d’horaire inscrit sur la feuille de Louis (pas de 15H). La finale et la petite finale sont à 16h.";


export const MEN_NOTE =
  "Demie-finale homme : croisement entre 17-18-19-20. Théoriquement 2 set 21. Arbitrage par PM 19/20.";

const MEN_META = {
  sheet: "M",
  size: 13,
  seeds: 13,
  byes: [1, 2, 3],
  ORDER: MEN_MATCHES.map((m) => m.id),
  LB: new Set(MEN_MATCHES.filter((m) => m.side === "lb").map((m) => m.id)),
  demi: [21, 22],
  finale: 23,
  third: 24,
  nMatches: 24,
  lGroups: [[6], [11, 12, 13, 14], [15, 16], [19, 20]],
  W: { 1: [4, 1, 2, 3, 5], 2: [7, 8, 9, 10], 3: [17, 18] },
  titles: { 21: "M21 · ½", 22: "M22 · ½", 23: "Finale", 24: "Petite finale" },
  schedule: MEN_SCHEDULE,
  notes: [MEN_NOTE],
};

const WOMEN_META = {
  sheet: "F",
  size: 14,
  seeds: 14,
  byes: [1, 2],
  ORDER: WOMEN_MATCHES.map((m) => m.id),
  LB: new Set(WOMEN_MATCHES.filter((m) => m.side === "lb").map((m) => m.id)),
  demi: [23, 24],
  finale: 25,
  third: 26,
  nMatches: 26,
  lGroups: [[9, 10], [13, 14, 15, 16], [17, 18], [21, 22]],
  W: { 1: [4, 1, 3, 5, 6, 2], 2: [7, 12, 11, 8], 3: [19, 20] },
  titles: { 23: "M23 · ½", 24: "M24 · ½", 25: "Finale", 26: "Petite finale" },
  schedule: WOMEN_SCHEDULE,
  notes: [WOMEN_NOTE, WOMEN_DEMIES_NOTE],
};

function storeOf(d) {
  if (!d.bracket) d.bracket = {};
  if (!d.bracket.louis) d.bracket.louis = { slots: {}, refs: {}, terrains: {}, times: {}, formats: {}, refPicks: {} };
  const L = d.bracket.louis;
  if (!L.slots) L.slots = {};
  if (!L.refs) L.refs = {};
  if (!L.terrains) L.terrains = {};
  if (!L.times) L.times = {};
  if (!L.formats) L.formats = {};
  if (!L.refPicks) L.refPicks = {};
  return L;
}

export function louisSheet(d) {
  if (d && d.bracket && (d.bracket.sheet === "M" || d.bracket.sheet === "F")) return d.bracket.sheet;
  if (d && d._div === "M") return "M";
  return "F";
}

export function louisMatches(sheet) {
  return sheet === "M" ? MEN_MATCHES : WOMEN_MATCHES;
}

export function louisMeta(sheet) {
  return sheet === "M" ? MEN_META : WOMEN_META;
}

// Nombre d'équipes engagées (même règle que core.nTeamsOf, sans import circulaire).
function teamCountOf(d) {
  const manual = d.bracket && d.bracket.nTeams;
  if (manual && manual > 0) return manual;
  const np = Object.keys(d.pairs || {}).length;
  return np || Object.keys(d.teams || {}).length;
}
export function louisCapacity(d) { return louisMeta(louisSheet(d)).seeds; }
// Au-delà des places de la feuille de Louis (13 H / 14 F), le tableau généré
// (8, 16 ou 32 places) prend le relais tant qu'aucun score Louis n'est saisi.
export function louisOverflow(d) {
  if (!d || !d.bracket) return false;
  if (d.bracket.formula === "ffvolley") return false;
  return teamCountOf(d) > louisCapacity(d);
}
export function usesLouis(d) {
  if (!d || !d.bracket) return true;
  if (d.bracket.formula === "ffvolley") return false;
  const keys = Object.keys(d.bracket.results || {}).map(Number);
  if (louisOverflow(d) && !d.bracket.louisLocked) return false;
  if (d.bracket.formula === "louis") return true;
  if (keys.some((k) => k >= 27)) return false;
  return true;
}

function copySlot(s) {
  return s ? { ...s, fallback: s.fallback ? { ...s.fallback } : undefined } : s;
}

export function writtenLabel(slot) {
  if (!slot) return "";
  if (slot.written != null && slot.written !== "") return slot.written;
  if (slot.kind === "seed") return `(${slot.n})`;
  if (slot.kind === "gm") return `GM${slot.n}`;
  if (slot.kind === "pm") return `PM${slot.n}`;
  if (slot.kind === "pm-choice") return `PM${(slot.options || []).join("/")}`;
  return "";
}

export function effectiveSlot(d, match, which) {
  const L = storeOf(d);
  const key = match.id + (which === "a" ? "A" : "B");
  const over = L.slots[key];
  if (over && over.kind && over.kind !== "empty") {
    return { slot: { ...over, source: "orga" }, flag: null, usedFallback: false, written: writtenLabel(match[which]) };
  }
  const raw = match[which];
  const needsFb = raw && (raw.fallback || raw.kind === "empty" || raw.kind === "pm-choice");
  if (needsFb && raw.fallback) {
    return { slot: { ...raw.fallback, source: "fallback" }, flag: raw.flag || null, usedFallback: true, written: writtenLabel(raw) };
  }
  if (raw && raw.kind === "empty") {
    return { slot: { kind: "empty", source: "written" }, flag: raw.flag || null, usedFallback: false, written: writtenLabel(raw) };
  }
  return { slot: { ...raw, source: "written" }, flag: raw && raw.flag ? raw.flag : null, usedFallback: false, written: writtenLabel(raw) };
}

export function effectiveRef(d, match) {
  const L = storeOf(d);
  const over = L.refs[match.id];
  if (over && over.kind && over.kind !== "inherit") {
    return { ref: { ...over, source: "orga" }, flag: null, pick: L.refPicks[match.id] || null };
  }
  const raw = match.ref || { kind: "none", written: "" };
  return { ref: { ...raw, source: "written" }, flag: raw.flag || null, pick: L.refPicks[match.id] || null };
}

function slotToG(slot) {
  if (!slot || slot.kind === "empty") return ["S", 0];
  if (slot.kind === "seed") return ["S", slot.n];
  if (slot.kind === "gm") return ["W", slot.n];
  if (slot.kind === "pm") return ["L", slot.n];
  if (slot.kind === "pm-choice") return ["L", (slot.fallback && slot.fallback.n) || (slot.options && slot.options[0]) || 0];
  return ["S", 0];
}

export function louisSpec(d) {
  const sheet = louisSheet(d);
  const matches = louisMatches(sheet);
  const meta = louisMeta(sheet);
  const G = {};
  const STAGE = {};
  const flags = [];
  const resolved = {};
  for (const m of matches) {
    const ea = effectiveSlot(d, m, "a");
    const eb = effectiveSlot(d, m, "b");
    G[m.id] = [slotToG(ea.slot), slotToG(eb.slot)];
    resolved[m.id] = { a: ea, b: eb, ref: effectiveRef(d, m), def: m };
    if (ea.flag) flags.push({ match: m.id, side: "A", key: ea.flag, text: LOUIS_FLAGS[ea.flag], usedFallback: ea.usedFallback });
    if (eb.flag) flags.push({ match: m.id, side: "B", key: eb.flag, text: LOUIS_FLAGS[eb.flag], usedFallback: eb.usedFallback });
    if (m.flags) {
      for (const k of m.flags) {
        if (!flags.some((f) => f.key === k && f.match === m.id)) {
          flags.push({ match: m.id, side: "ref", key: k, text: LOUIS_FLAGS[k], usedFallback: false });
        }
      }
    }
    STAGE[m.id] = m.side === "final" ? "Finale" : m.side === "petite" ? "Petite finale" : m.side === "semi" ? "Demi-finale" : m.side === "lb" ? "Tableau perdant" : "Tableau gagnant";
  }
  return {
    ...meta,
    louis: true,
    G,
    STAGE,
    flags,
    resolved,
    matches,
    sheet,
  };
}

export function matchTime(d, match) {
  const L = storeOf(d);
  return (L.times[match.id] != null && L.times[match.id] !== "") ? L.times[match.id] : match.time;
}

export function matchTerrain(d, match) {
  const L = storeOf(d);
  if (L.terrains[match.id] != null && L.terrains[match.id] !== "") return String(L.terrains[match.id]);
  const info = (d.bracket.info || {})[match.id];
  if (info && info.court) return String(info.court);
  return match.terrain || "";
}

export function matchFormat(d, match) {
  const L = storeOf(d);
  return L.formats[match.id] || null;
}

export function setLouisSlot(d, matchId, which, slot) {
  storeOf(d).slots[matchId + (which === "a" ? "A" : "B")] = slot;
}

export function setLouisRef(d, matchId, ref) {
  storeOf(d).refs[matchId] = ref;
}

export function setLouisTerrain(d, matchId, terrain) {
  storeOf(d).terrains[matchId] = terrain;
  if (!d.bracket.info) d.bracket.info = {};
  if (!d.bracket.info[matchId]) d.bracket.info[matchId] = {};
  d.bracket.info[matchId].court = terrain;
}

export function setLouisTime(d, matchId, time) {
  storeOf(d).times[matchId] = time;
  if (!d.bracket.info) d.bracket.info = {};
  if (!d.bracket.info[matchId]) d.bracket.info[matchId] = {};
  d.bracket.info[matchId].time = time;
}

export function setLouisFormat(d, matchId, format) {
  storeOf(d).formats[matchId] = format;
}

export function setLouisRefPick(d, matchId, teamId) {
  storeOf(d).refPicks[matchId] = teamId;
}

export function clearLouisOverride(d, matchId, field) {
  const L = storeOf(d);
  if (field === "a") delete L.slots[matchId + "A"];
  else if (field === "b") delete L.slots[matchId + "B"];
  else if (field === "ref") { delete L.refs[matchId]; delete L.refPicks[matchId]; }
  else if (field === "terrain") { delete L.terrains[matchId]; if (d.bracket.info && d.bracket.info[matchId]) d.bracket.info[matchId].court = ""; }
  else if (field === "time") { delete L.times[matchId]; if (d.bracket.info && d.bracket.info[matchId]) d.bracket.info[matchId].time = ""; }
  else if (field === "format") delete L.formats[matchId];
}

/** Positions (x, y) dans une toile 1100×700, fidèles aux photos de Louis. */
export const LAYOUT_M = {
  width: 1100, height: 700,
  pos: {
    4: [20, 80], 1: [20, 170], 2: [20, 260],
    3: [20, 380], 5: [20, 470],
    7: [215, 80], 8: [215, 215], 9: [215, 380], 10: [215, 470],
    17: [410, 148], 18: [410, 425],
    21: [410, 270], 22: [600, 270],
    19: [600, 70], 16: [790, 70], 14: [980, 40], 13: [980, 130],
    20: [600, 200], 15: [790, 200], 12: [980, 250], 11: [980, 340],
    23: [480, 545], 24: [700, 545],
    6: [980, 545],
  },
};

export const LAYOUT_F = {
  width: 1100, height: 760,
  pos: {
    4: [20, 70], 1: [20, 150], 3: [20, 230],
    5: [20, 330], 6: [20, 410], 2: [20, 500],
    7: [215, 70], 12: [215, 190], 11: [215, 370], 8: [215, 500],
    19: [410, 130], 20: [410, 435],
    23: [410, 280], 24: [600, 280],
    21: [600, 70], 17: [790, 70], 13: [980, 30], 14: [980, 120],
    22: [600, 200], 18: [790, 200], 15: [980, 230], 16: [980, 320],
    25: [480, 590], 26: [700, 590],
    10: [980, 500], 9: [980, 590],
  },
};

export function louisLayout(sheet) {
  return sheet === "M" ? LAYOUT_M : LAYOUT_F;
}

export function formatRefLabel(ref, pickName) {
  if (!ref) return "";
  if (ref.kind === "none") return "";
  if (ref.kind === "pool") return pickName ? `Arbitrage : ${pickName} (poule ${ref.n})` : `Arbitrage : poule ${ref.n}`;
  if (ref.kind === "gm-or") return pickName ? `Arbitrage : ${pickName}` : `Arbitrage : GM${(ref.options || []).join(" ou ")}`;
  if (ref.kind === "pm-split") return pickName ? `Arbitrage : ${pickName}` : `Arbitrage : ${(ref.written || "PM 19/20")}`;
  if (ref.kind === "gm") return pickName ? `Arbitrage : ${pickName}` : `Arbitrage : GM${ref.n}`;
  if (ref.kind === "pm") return pickName ? `Arbitrage : ${pickName}` : `Arbitrage : PM${ref.n}`;
  if (ref.kind === "team") return pickName ? `Arbitrage : ${pickName}` : (ref.written || "Arbitre");
  return ref.written ? `Arbitrage : ${ref.written}` : "";
}
