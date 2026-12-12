/** Horaires prévus (feuille de Louis + saisie organisateur) et heures estimées en direct. Fuseau America/Martinique. */
import * as Louis from "./louis-brackets.mjs";
import * as C from "./core.mjs";
import * as Conducteur from "./conducteur.mjs";
import { isE4, e4Def } from "./e4bracket.mjs";

export const TZ = "America/Martinique";
export const LOUIS_START_MIN = 11 * 60 + 30; // 11H30 inscrit
export const DEFAULT_DURATION = 30; // créneaux de 30 min sur les feuilles
export const LOUIS_FINALS_MIN = 16 * 60;

/** Créneaux inscrits sur les feuilles de Louis (hommes : M21–M22 à 15H ; femmes : pas de 15H pour les demies). */
const LOUIS_WAVES = {
  M: [
    { time: "11H30", ids: [1, 2, 3] },
    { time: "12H00", ids: [4, 5, 6] },
    { time: "12H30", ids: [7, 8, 9] },
    { time: "13H00", ids: [10, 11, 12] },
    { time: "13H30", ids: [13, 14, 15] },
    { time: "14H00", ids: [16, 17, 18] },
    { time: "14H30", ids: [19, 20] },
    { time: "15H", ids: [21, 22] },
    { time: "16h", ids: [23, 24], finals: true },
  ],
  F: [
    { time: "11H30", ids: [1, 2, 3] },
    { time: "12H00", ids: [4, 5, 6] },
    { time: "12H30", ids: [7, 8, 9] },
    { time: "13H00", ids: [10, 11, 12] },
    { time: "13H30", ids: [13, 14, 15, 16] },
    { time: "14H00", ids: [17, 18, 19, 20] },
    { time: "14H30", ids: [21, 22] },
    // M23–M24 : pas d'horaire inscrit (pas de 15H sur la feuille)
    { time: "", ids: [23, 24], unwritten: true, semis: true },
    { time: "16h", ids: [25, 26], finals: true },
  ],
};

export function parseHourToMin(s) {
  if (s == null || s === "") return null;
  const t = String(s).trim();
  const m = t.match(/^(\d{1,2})\s*[hH:]\s*(\d{2})?$/);
  if (!m) return null;
  const h = +m[1], min = m[2] != null && m[2] !== "" ? +m[2] : 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function fmtMin(min) {
  if (min == null || !Number.isFinite(min)) return "";
  const n = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(n / 60), m = n % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Affichage proche de Louis (« 11H30 », « 16h ») si c'est un créneau rond, sinon HH:MM. */
export function fmtPlan(min, source) {
  const clock = fmtMin(min);
  if (!clock) return "";
  if (source === "louis") {
    const [h, m] = clock.split(":").map(Number);
    if (m === 0) return `${h}h`;
    return `${h}H${String(m).padStart(2, "0")}`;
  }
  return clock;
}

export function planningOf(doc) {
  const p = (doc && doc.meta && doc.meta.planning) || {};
  const start = parseHourToMin(p.start) != null ? parseHourToMin(p.start) : LOUIS_START_MIN;
  const durationMin = Number(p.durationMin) > 0 ? Number(p.durationMin) : DEFAULT_DURATION;
  const finals = parseHourToMin(p.finals);
  const poolStart = parseHourToMin(p.poolStart);
  const poolDurationMin = Number(p.poolDurationMin) > 0 ? Number(p.poolDurationMin) : durationMin;
  return {
    start,
    durationMin,
    finals: finals != null ? finals : LOUIS_FINALS_MIN,
    poolStart,
    poolDurationMin,
    auto: p.auto !== false,
    overrides: p.overrides && typeof p.overrides === "object" ? { ...p.overrides } : {},
  };
}

export function setPlanning(doc, patch) {
  if (!doc.meta) doc.meta = {};
  const cur = { ...(doc.meta.planning || {}), ...patch };
  if (patch && patch.overrides) cur.overrides = { ...(doc.meta.planning && doc.meta.planning.overrides), ...patch.overrides };
  doc.meta.planning = cur;
  return planningOf(doc);
}

function overrideMin(plan, div, mid) {
  const raw = plan.overrides[`${div}:${mid}`];
  return parseHourToMin(raw);
}

function louisDefaultMin(div, mid) {
  const waves = LOUIS_WAVES[div] || [];
  for (const w of waves) {
    if (w.ids.includes(Number(mid))) {
      if (w.unwritten) return null;
      return parseHourToMin(w.time);
    }
  }
  return null;
}

function sheetOf(div) {
  return div === "F" ? "F" : "M";
}

function standardTeamCount(div) {
  return div === "F" ? 14 : 13;
}

function courtsForDiv(doc, div) {
  const cd = Conducteur.ensureConducteur(doc);
  const mine = cd.courts.filter((t) => t !== "7" && Conducteur.courtGender(cd, t) === div);
  if (mine.length) return mine.length;
  return 3;
}

function matchesPlayedInBracket(view) {
  if (!Louis.usesLouis(view)) return [];
  const spec = Louis.louisSpec(view);
  return (spec.matches || []).filter((m) => m && m.id);
}

/** Recalcul automatique des créneaux à partir de l'heure de début, de la durée, et du nombre d'équipes / terrains. */
export function autoWaves(doc, div) {
  const plan = planningOf(doc);
  const view = C.bindDoc(doc, div);
  const n = C.nTeamsOf(view);
  const wavesTpl = LOUIS_WAVES[div] || LOUIS_WAVES.M;
  const standard = n === 0 || n === standardTeamCount(div);
  if (standard && plan.durationMin === DEFAULT_DURATION && plan.start === LOUIS_START_MIN) {
    // Grille fidèle à Louis (les demies F restent sans horaire inscrit).
    return wavesTpl.map((w, i) => {
      const min = w.finals ? plan.finals : w.unwritten ? null : parseHourToMin(w.time);
      return { ...w, min, source: w.unwritten ? "none" : (w.finals ? "louis" : "louis"), i };
    });
  }
  // Journée décalée ou durée différente, même groupement de matchs que Louis, horaires glissés / resserrés.
  if (standard) {
    let k = 0;
    return wavesTpl.map((w, i) => {
      if (w.unwritten) {
        // Pas d'horaire inventé pour un créneau que Louis n'a pas écrit (demies F).
        return { ...w, min: null, source: "none", i };
      }
      if (w.finals) {
        const src = plan.finals === LOUIS_FINALS_MIN ? "louis" : "orga";
        return { ...w, min: plan.finals, source: src, i };
      }
      const min = plan.start + k * plan.durationMin;
      k++;
      return { ...w, min, source: "auto", i };
    });
  }
  // Moins (ou plus) d'équipes : on remplit les terrains de la catégorie par vagues de durée choisie.
  const courts = courtsForDiv(doc, div);
  const ids = matchesPlayedInBracket(view).filter((m) => m.side !== "final" && m.side !== "petite").map((m) => m.id);
  const finals = matchesPlayedInBracket(view).filter((m) => m.side === "final" || m.side === "petite").map((m) => m.id);
  const packed = [];
  for (let i = 0; i < ids.length; i += courts) {
    packed.push({ ids: ids.slice(i, i + courts), min: plan.start + packed.length * plan.durationMin, source: "auto" });
  }
  if (finals.length) packed.push({ ids: finals, min: plan.start + packed.length * plan.durationMin, source: "auto", finals: true });
  return packed;
}

export function plannedOfMatch(doc, div, mid) {
  const plan = planningOf(doc);
  const over = overrideMin(plan, div, mid);
  if (over != null) return { min: over, source: "orga", label: fmtMin(over) };
  const view = C.bindDoc(doc, div);
  if (isE4(view)) {
    const def = e4Def(mid);
    const min = def ? parseHourToMin(def.time) : null;
    return min != null ? { min, source: "orga", label: fmtMin(min) } : { min: null, source: "none", label: "" };
  }
  // Saisie directe sur la case Louis (organisateur), distincte de la grille.
  if (Louis.usesLouis(view)) {
    const L = view.bracket && view.bracket.louis;
    const raw = L && L.times && L.times[mid];
    if (raw != null && String(raw).trim()) {
      const min = parseHourToMin(raw);
      if (min != null) return { min, source: "orga", label: fmtMin(min) };
    }
  }
  const waves = autoWaves(doc, div);
  for (const w of waves) {
    if ((w.ids || []).includes(Number(mid))) {
      if (w.min == null) return { min: null, source: "none", label: "", unwritten: true };
      return { min: w.min, source: w.source || "louis", label: fmtPlan(w.min, w.source || "louis"), unwritten: !!w.unwritten };
    }
  }
  const louis = louisDefaultMin(div, mid);
  if (louis != null) return { min: louis, source: "louis", label: fmtPlan(louis, "louis") };
  return { min: null, source: "none", label: "" };
}

export function eventStamp(doc, minOfDay, now = Date.now()) {
  if (minOfDay == null) return null;
  const date = (doc && doc.meta && doc.meta.date) || "";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : new Date(now).toLocaleDateString("en-CA", { timeZone: TZ });
  const hh = String(Math.floor(minOfDay / 60) % 24).padStart(2, "0");
  const mm = String(minOfDay % 60).padStart(2, "0");
  return new Date(`${day}T${hh}:${mm}:00-04:00`).getTime();
}

export function fmtClock(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ, hour12: false });
}

function matchKey(div, phase, id) {
  return `${div}-${phase}-${id}`;
}

function durationMs(doc, finished) {
  const plan = planningOf(doc);
  const fallback = plan.durationMin * 60 * 1000;
  const samples = [];
  for (const x of finished) {
    if (x.started && x.ended && x.ended > x.started) {
      const d = x.ended - x.started;
      if (d >= 8 * 60 * 1000 && d <= 90 * 60 * 1000) samples.push(d);
    }
  }
  if (samples.length >= 2) {
    samples.sort((a, b) => a - b);
    return samples[Math.floor(samples.length / 2)];
  }
  return fallback;
}

function itemTimes(doc, item) {
  const cd = Conducteur.ensureConducteur(doc);
  const started = (item.started) || (cd.launched && cd.launched[item.key] && cd.launched[item.key].at) || null;
  let ended = item.doneAt || 0;
  if (item.phase === "bracket" || item.phase === "tableau") {
    const view = C.bindDoc(doc, item.div);
    const info = view.bracket && view.bracket.info && view.bracket.info[item.id];
    const res = view.bracket && view.bracket.results && view.bracket.results[item.id];
    ended = (info && info.doneAt) || (res && res.doneAt) || ended;
  }
  if (item.phase === "pool" || item.phase === "poule") {
    const view = C.bindDoc(doc, item.div);
    const m = view.matches && view.matches[item.id];
    ended = (m && m.doneAt) || ended;
  }
  return { started, ended };
}

/** Carte des heures estimées pour tous les matchs (poules + tableau), calculée à partir du plan et de l'avancement réel. */
export function estimateMap(doc, now = Date.now()) {
  // Étape 4 : tant qu'aucun score n'est saisi et qu'aucune heure de départ n'est fixée, pas d'heure inventée.
  if (doc && doc.meta && doc.meta.customBracket === "etape4" && !(doc.meta.planning && doc.meta.planning.poolStart)) {
    const divs = Object.values(doc.divisions || {});
    const scored = (x) => Array.isArray(x) ? x.some(scored) : !!(x && typeof x === "object" && ((Array.isArray(x.s) && x.s.length) || Object.values(x).some(scored)));
    const started = divs.some((d) => scored(d.matches));
    if (!started) return {};
  }
  if (!doc) return {};
  const plan = planningOf(doc);
  const q = Conducteur.fullQueue(doc) || [];
  const finished = [];
  const rows = q.map((item) => {
    const t = itemTimes(doc, item);
    const mid = item.id != null ? item.id : item.mid;
    const phase = item.phase === "pool" ? "pool" : "bracket";
    let planned = { min: null, source: "none", label: "" };
    if (phase === "bracket" && mid != null) planned = plannedOfMatch(doc, item.div, mid);
    else if (phase === "pool" && plan.poolStart != null) {
      planned = { min: null, source: "auto", label: "" }; // filled in leveling pass
    }
    return { item, mid, phase, ...t, planned, key: item.key };
  });
  rows.filter((r) => r.ended && r.item.status === "done").forEach((r) => finished.push(r));
  const avg = durationMs(doc, finished);
  const cd = Conducteur.ensureConducteur(doc);
  const courtFreeAt = {};
  cd.courts.forEach((c) => { courtFreeAt[c] = now; });
  // Courts already busy
  Object.entries(cd.live || {}).forEach(([court, live]) => {
    if (!live) return;
    const row = rows.find((r) => r.key === live.key);
    const start = (row && row.started) || now;
    courtFreeAt[court] = start + avg;
  });

  const out = {};
  // Pool planned waves if organiser set a pool start (otherwise no invented pool plan).
  if (plan.poolStart != null) {
    const poolItems = rows.filter((r) => r.phase === "pool");
    const byDiv = { F: [], M: [] };
    poolItems.forEach((r) => byDiv[r.item.div] && byDiv[r.item.div].push(r));
    for (const div of ["F", "M"]) {
      const courts = courtsForDiv(doc, div);
      const list = byDiv[div];
      let wave = 0;
      for (let i = 0; i < list.length; i += courts) {
        const min = plan.poolStart + wave * plan.poolDurationMin;
        list.slice(i, i + courts).forEach((r) => {
          r.planned = { min, source: "orga", label: fmtMin(min) };
        });
        wave++;
      }
    }
  }

  const busyTeamUntil = {};
  const bumpTeam = (id, div, ts) => {
    if (!id) return;
    const k = div + ":" + id;
    busyTeamUntil[k] = Math.max(busyTeamUntil[k] || 0, ts);
  };

  for (const r of rows) {
    const st = r.item.status;
    if (st === "done" || st === "bye") {
      const ended = r.ended || now;
      bumpTeam(r.item.a, r.item.div, ended);
      bumpTeam(r.item.b, r.item.div, ended);
      out[r.key] = {
        status: st === "bye" ? "bye" : "done",
        planned: r.planned,
        at: ended || null,
        label: st === "bye" ? "" : (ended ? `terminé ${fmtClock(ended)}` : "terminé"),
      };
      continue;
    }
    if (st === "live") {
      const start = r.started || now;
      const etaEnd = start + avg;
      bumpTeam(r.item.a, r.item.div, etaEnd);
      bumpTeam(r.item.b, r.item.div, etaEnd);
      if (r.item.court) courtFreeAt[r.item.court] = etaEnd;
      out[r.key] = {
        status: "live",
        planned: r.planned,
        started: start,
        etaEnd,
        label: "en cours",
      };
      continue;
    }
    const plannedTs = eventStamp(doc, r.planned.min, now);
    const teamA = busyTeamUntil[r.item.div + ":" + r.item.a] || 0;
    const teamB = busyTeamUntil[r.item.div + ":" + r.item.b] || 0;
    const teamsReady = Math.max(teamA, teamB, now);
    const sugg = Conducteur.suggestCourt(doc, r.item);
    const courtReady = sugg && courtFreeAt[sugg] ? courtFreeAt[sugg] : now;
    let at = Math.max(teamsReady, courtReady);
    if (plannedTs && plannedTs > at) at = plannedTs;
    const etaEnd = at + avg;
    bumpTeam(r.item.a, r.item.div, etaEnd);
    bumpTeam(r.item.b, r.item.div, etaEnd);
    if (sugg) courtFreeAt[sugg] = etaEnd;
    const clock = fmtClock(at);
    const planLab = r.planned.label;
    let label = "";
    if (clock && planLab) {
      const same = clock.replace(":", "H") === String(planLab).replace("h", "H").replace(":", "H") || clock === planLab;
      label = same ? `prévu ${clock}` : `vers ${clock}`;
      if (!same && r.planned.source === "louis") label = `vers ${clock} (prévu ${planLab})`;
      else if (!same) label = `vers ${clock}`;
    } else if (clock) {
      label = `vers ${clock}`;
    } else if (planLab) {
      label = `prévu ${planLab}`;
    }
    if (r.planned.unwritten && clock) label = `vers ${clock}`;
    out[r.key] = {
      status: "next",
      planned: r.planned,
      at,
      etaEnd,
      label,
      unwritten: !!r.planned.unwritten,
    };
  }
  return out;
}

export function estimateForItem(map, item) {
  if (!map || !item) return null;
  return map[item.key] || null;
}

export function nextMatchByTeam(doc, map) {
  const q = Conducteur.fullQueue(doc) || [];
  const out = {};
  for (const item of q) {
    if (item.status === "done" || item.status === "bye") continue;
    const est = map[item.key];
    for (const tid of [item.a, item.b]) {
      if (!tid || tid === C.BYE) continue;
      const k = item.div + ":" + tid;
      if (out[k]) continue;
      out[k] = { item, est };
    }
  }
  return out;
}

export const LOUIS_UNWRITTEN = [
  {
    sheet: "Femmes",
    matches: "M23 et M24 (demies)",
    note: "Pas de créneau 15H ni d'autre horaire inscrit sur la feuille (finale et petite finale à 16h). L'heure n'est pas inventée : elle n'apparaît que si l'organisateur la saisit, ou comme estimation en direct « vers HH:MM ».",
  },
];
