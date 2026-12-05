/** Palmarès et statistiques uniquement à partir des classements officiels et des scores saisis. Rien n'est inventé. */
import { classementsPublic } from "./classements-data.mjs";
import { SEED_PLAYERS } from "./joueurs-seed.mjs";
import * as C from "./core.mjs";

export const fold = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’]/g, "'").replace(/\s+/g, " ").trim();

function capsToken(w) {
  const letters = String(w || "").replace(/['’\-]/g, "");
  return letters.length > 1 && letters === letters.toUpperCase() && /[A-ZÀÂÄÈÉÊËÎÏÔÖÙÛÜÇŒÆ]/.test(letters);
}

/** « HOARHER Victor », « HARDY-DESSOURCES Brice », « MARTIN Amélie ». */
export function parseOfficialPerson(s) {
  const raw = String(s || "").replace(/\s+/g, " ").trim();
  if (!raw) return null;
  const parts = raw.split(" ");
  if (parts.length === 1) return { family: parts[0], given: "", official: raw };
  if (capsToken(parts[0])) {
    let i = 0;
    while (i < parts.length - 1 && capsToken(parts[i])) i++;
    if (i === 0) i = parts.length - 1;
    return { family: parts.slice(0, i).join(" "), given: parts.slice(i).join(" "), official: raw };
  }
  return { family: parts.slice(0, -1).join(" "), given: parts[parts.length - 1], official: raw };
}

export function slugPerson(div, family, given) {
  const f = fold(family).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const g = fold(given).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return [String(div || "x").toLowerCase(), f, g].filter(Boolean).join("-");
}

export function displayFirstLast(p) {
  const given = (p && p.given) || "";
  const family = (p && p.family) || "";
  return [given, family].filter(Boolean).join(" ") || (p && p.official) || "—";
}

export function displayOfficial(p) {
  if (!p) return "—";
  if (p.official) return p.official;
  return [p.family, p.given].filter(Boolean).join(" ");
}

function editDist(a, b) {
  const x = fold(a), y = fold(b);
  if (x === y) return 0;
  const n = x.length, m = y.length;
  if (Math.abs(n - m) > 1) return 99;
  const dp = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array(m + 1);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const c = x[i - 1] === y[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + c);
    }
  }
  return dp[n][m];
}

function parsePoints(cell) {
  if (cell == null || cell === "") return { value: null, label: "—", played: false };
  const label = String(cell).trim();
  const low = fold(label);
  if (low === "f (0)" || /^f\b/.test(low)) return { value: 0, label, played: false, forfeit: true };
  const n = Number(label.replace("*", "").replace(",", ".").replace(/[^\d.\-]/g, ""));
  if (!Number.isFinite(n)) return { value: null, label, played: false };
  return { value: n, label, played: n > 0 || label === "0" || label.startsWith("0") };
}

function officialDocs() {
  return (classementsPublic || []).filter((c) => !c.archived);
}

function matchSeed(div, family, given) {
  const g = fold(given), f = fold(family);
  const pool = SEED_PLAYERS.filter((p) => p.category === div);
  const exact = pool.find((p) => fold(p.nom) === f && fold(p.prenom) === g);
  if (exact) return exact;
  if (g) {
    const close = pool.filter((p) => fold(p.prenom) === g && editDist(p.nom, family) <= 1);
    if (close.length === 1) return close[0];
    const contain = pool.filter((p) => fold(p.prenom) === g && (fold(p.nom).includes(f) || f.includes(fold(p.nom))) && f.length >= 4);
    if (contain.length === 1) return contain[0];
  }
  return null;
}

function emptyPlayer(div, parsed) {
  const seed = matchSeed(div, parsed.family, parsed.given);
  const family = seed ? seed.nom : parsed.family;
  const given = seed ? seed.prenom : parsed.given;
  const id = seed ? seed.id : slugPerson(div, parsed.family, parsed.given);
  return {
    id,
    div,
    family,
    given,
    official: parsed.official,
    seedId: seed ? seed.id : "",
    partnerships: [],
    etapes: {},
    general: null,
  };
}

function upsertPerson(map, div, raw) {
  const parsed = parseOfficialPerson(raw);
  if (!parsed) return null;
  const seed = matchSeed(div, parsed.family, parsed.given);
  const id = seed ? seed.id : slugPerson(div, parsed.family, parsed.given);
  if (!map.has(id)) map.set(id, emptyPlayer(div, parsed));
  const p = map.get(id);
  if (parsed.official && !p.officials) p.officials = [];
  if (parsed.official && p.officials && !p.officials.includes(parsed.official)) p.officials.push(parsed.official);
  return p;
}

/** Index officiel : joueuses/joueurs, paires, palmarès, évolution. */
export function buildOfficialIndex() {
  const people = new Map();
  const pairs = [];
  const docs = officialDocs();
  const etapes = docs.filter((c) => c.kind === "etape");
  const generals = docs.filter((c) => c.kind === "general" && c.current);

  for (const doc of etapes) {
    const n = doc.etape;
    const date = doc.date || "";
    const dateLabel = doc.dateLabel || "";
    (doc.rows || []).forEach((row) => {
      const a = upsertPerson(people, doc.div, row.p1);
      const b = upsertPerson(people, doc.div, row.p2);
      const pts = parsePoints((row.cells || [])[0]);
      const rec = {
        etape: n,
        date,
        dateLabel,
        place: row.rank || "",
        points: pts,
        partnerOfficial: "",
        partnerId: "",
        p1: row.p1,
        p2: row.p2,
      };
      if (a) {
        const copy = { ...rec, partnerOfficial: row.p2, partnerId: b ? b.id : "" };
        a.etapes[n] = a.etapes[n] || [];
        a.etapes[n].push(copy);
        a.partnerships.push({ etape: n, partnerId: b ? b.id : "", partnerOfficial: row.p2, place: row.rank, points: pts });
      }
      if (b) {
        const copy = { ...rec, partnerOfficial: row.p1, partnerId: a ? a.id : "" };
        b.etapes[n] = b.etapes[n] || [];
        b.etapes[n].push(copy);
        b.partnerships.push({ etape: n, partnerId: a ? a.id : "", partnerOfficial: row.p1, place: row.rank, points: pts });
      }
      pairs.push({
        key: `${doc.div}-e${n}-${fold(row.p1)}-${fold(row.p2)}`,
        div: doc.div,
        etape: n,
        p1: row.p1,
        p2: row.p2,
        idA: a ? a.id : "",
        idB: b ? b.id : "",
        place: row.rank || "",
        points: pts,
        date,
        dateLabel,
      });
    });
  }

  for (const doc of generals) {
    (doc.rows || []).forEach((row) => {
      const cells = row.cells || [];
      const ev = [1, 2, 3].map((i) => parsePoints(cells[i - 1]));
      const total = parsePoints(cells[3]);
      const a = upsertPerson(people, doc.div, row.p1);
      const b = upsertPerson(people, doc.div, row.p2);
      const rec = {
        place: row.rank || "",
        ev,
        total,
        p1: row.p1,
        p2: row.p2,
        partnerOfficial: "",
        partnerId: "",
        editionLabel: doc.editionLabel || "Après 3 étapes",
      };
      if (a) {
        a.general = a.general || [];
        a.general.push({ ...rec, partnerOfficial: row.p2, partnerId: b ? b.id : "" });
      }
      if (b) {
        b.general = b.general || [];
        b.general.push({ ...rec, partnerOfficial: row.p1, partnerId: a ? a.id : "" });
      }
    });
  }

  const list = [...people.values()].sort((x, y) =>
    fold(x.family).localeCompare(fold(y.family), "fr") || fold(x.given).localeCompare(fold(y.given), "fr")
  );
  return { people: Object.fromEntries(list.map((p) => [p.id, p])), list, pairs };
}

let _cache = null;
export function officialIndex() {
  if (!_cache) _cache = buildOfficialIndex();
  return _cache;
}

export function getPlayer(id) {
  return officialIndex().people[id] || null;
}

export function peopleOf(div) {
  return officialIndex().list.filter((p) => !div || p.div === div);
}

/** Extraire les matchs terminés d'un document d'étape saisi (scores réels uniquement). */
export function resultsFromDoc(doc) {
  if (!doc) return [];
  const out = [];
  for (const key of ["F", "M"]) {
    const view = C.bindDoc(JSON.parse(JSON.stringify({ ...doc, divisions: doc.divisions })), key);
    if (!view || !view.teams) continue;
    const nameOf = (id) => (id && view.teams[id] ? view.teams[id].name : "");
    const poolR = C.rulesOf(view, "pool");
    for (const m of Object.values(view.matches || {})) {
      const sc = C.scoreOf(m.s, m.forfeit, poolR);
      if (!sc) continue;
      const sets = (m.s || []).filter((s) => s && (s[0] || s[1]));
      let swA = 0, swB = 0, pfA = 0, pfB = 0;
      sets.forEach((s) => {
        const a = Number(s[0]) || 0, b = Number(s[1]) || 0;
        pfA += a; pfB += b;
        if (a > b) swA++; else if (b > a) swB++;
      });
      out.push({
        div: key,
        phase: "poule",
        a: m.a, b: m.b,
        nameA: nameOf(m.a), nameB: nameOf(m.b),
        winner: sc.winner === "A" ? m.a : m.b,
        swA, swB, pfA, pfB,
        forfeit: !!m.forfeit,
        score: C.fmtSets(m.s),
      });
    }
    const br = C.resolveBracket(view);
    const brR = C.rulesOf(view, "bracket");
    for (const mid of br.spec.ORDER || []) {
      const r = br.res[mid];
      if (!r || r.status !== "done" || !r.a || !r.b || r.a === C.BYE || r.b === C.BYE) continue;
      const sets = (r.s || []).filter((s) => s && (s[0] || s[1]));
      let swA = 0, swB = 0, pfA = 0, pfB = 0;
      sets.forEach((s) => {
        const a = Number(s[0]) || 0, b = Number(s[1]) || 0;
        pfA += a; pfB += b;
        if (a > b) swA++; else if (b > a) swB++;
      });
      out.push({
        div: key,
        phase: "tableau",
        mid,
        a: r.a, b: r.b,
        nameA: nameOf(r.a), nameB: nameOf(r.b),
        winner: r.winner,
        swA, swB, pfA, pfB,
        forfeit: !!r.forfeit,
        score: C.fmtSets(r.s),
      });
    }
  }
  return out;
}

function acc() {
  return { played: 0, wins: 0, losses: 0, sw: 0, sl: 0, pf: 0, pa: 0, forfeits: 0 };
}

function addResult(st, won, sw, sl, pf, pa, forfeit) {
  st.played++;
  if (won) st.wins++; else st.losses++;
  st.sw += sw; st.sl += sl; st.pf += pf; st.pa += pa;
  if (forfeit) st.forfeits++;
}

/** Stats de paires à partir des scores saisis d'un document. */
export function pairStatsFromResults(results, div) {
  const map = new Map();
  const get = (id, name) => {
    if (!id) return null;
    if (!map.has(id)) map.set(id, { id, name: name || id, div, ...acc() });
    const s = map.get(id);
    if (name && (!s.name || s.name === id)) s.name = name;
    return s;
  };
  for (const r of results) {
    if (div && r.div !== div) continue;
    const A = get(r.a, r.nameA), B = get(r.b, r.nameB);
    if (!A || !B) continue;
    const aWon = r.winner === r.a;
    addResult(A, aWon, r.swA, r.swB, r.pfA, r.pfB, r.forfeit && !aWon);
    addResult(B, !aWon, r.swB, r.swA, r.pfB, r.pfA, r.forfeit && aWon);
  }
  return [...map.values()].sort((a, b) => b.wins - a.wins || b.pf - a.pf || (a.name || "").localeCompare(b.name || "", "fr"));
}

export function headToHead(results, idA, idB) {
  const meetings = [];
  for (const r of results) {
    const direct = (r.a === idA && r.b === idB) || (r.a === idB && r.b === idA);
    if (!direct) continue;
    const aIsA = r.a === idA;
    meetings.push({
      ...r,
      won: r.winner === idA,
      pf: aIsA ? r.pfA : r.pfB,
      pa: aIsA ? r.pfB : r.pfA,
      sw: aIsA ? r.swA : r.swB,
      sl: aIsA ? r.swB : r.swA,
    });
  }
  const w = meetings.filter((m) => m.won).length;
  return {
    meetings,
    played: meetings.length,
    wins: w,
    losses: meetings.length - w,
    sw: meetings.reduce((s, m) => s + m.sw, 0),
    sl: meetings.reduce((s, m) => s + m.sl, 0),
    pf: meetings.reduce((s, m) => s + m.pf, 0),
    pa: meetings.reduce((s, m) => s + m.pa, 0),
  };
}

/** Lier une paire saisie (nom d'équipe) à des fiches officielles, si les noms correspondent. */
export function officialIdsFromTeamName(name, div) {
  const bits = String(name || "").split("/").map((s) => s.trim()).filter(Boolean);
  const ids = [];
  for (const b of bits) {
    const parsed = C.splitPersonLabel ? C.splitPersonLabel(b) : null;
    const official = parseOfficialPerson(b);
    const family = (parsed && parsed.family) || (official && official.family) || "";
    const given = (parsed && parsed.given) || (official && official.given) || "";
    const seed = matchSeed(div, family, given);
    if (seed) { ids.push(seed.id); continue; }
    const slug = slugPerson(div, family || b, given);
    const p = officialIndex().people[slug];
    if (p) ids.push(p.id);
  }
  return ids;
}
