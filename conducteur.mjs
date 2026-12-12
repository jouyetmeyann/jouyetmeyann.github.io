/** Conducteur de jeu : attribution des terrains, file d'attente, prochain match. */
import * as C from "./core.mjs";
import { isE4, resolveE4, E4_MATCHES, e4Label } from "./e4bracket.mjs";
import { usesLouis, louisSpec, matchTerrain, setLouisTerrain, formatRefLabel, effectiveRef } from "./louis-brackets.mjs";
import { DEFAULT_COURTS, DEFAULT_COURT_GENDER, FINAL_COURTS } from "./plan-site.mjs";

/** Étape 4 : terrains des finales et petites finales, par genre. Pour changer, modifier ces numéros. */
export const E4_FINAL_COURTS = {
  M: { final: "1", petite: "2" },
  F: { final: "4", petite: "5" },
};

/** Étape 4 : un match ne se propose que sur les terrains de son genre, plus les terrains sans genre (le 7). */
export function courtFitsDiv(doc, court, div) {
  const g = courtGender(doc, court);
  return !g || !div || g === div;
}

const sameList = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);

export function ensureConducteur(doc) {
  if (!doc.meta) doc.meta = {};
  if (!doc.meta.conducteur) {
    doc.meta.conducteur = {
      nCourts: 6,
      courts: DEFAULT_COURTS.slice(),
      courtGender: { ...DEFAULT_COURT_GENDER },
      court7: false,
      live: {},
      launched: {},
    };
  }
  const cd = doc.meta.conducteur;
  if (!cd.courtGender || typeof cd.courtGender !== "object") {
    cd.courtGender = { ...DEFAULT_COURT_GENDER };
    // Ancien défaut à 3 terrains partagés → 3 H + 3 F.
    if (!Array.isArray(cd.courts) || sameList(cd.courts, ["1", "2", "3"]) || cd.nCourts === 3 && (!cd.courts || cd.courts.length <= 3)) {
      cd.courts = DEFAULT_COURTS.slice();
    }
  }
  if (!Array.isArray(cd.courts) || !cd.courts.length) cd.courts = DEFAULT_COURTS.slice();
  if (cd.court7) {
    if (!cd.courts.includes("7")) cd.courts.push("7");
  } else {
    cd.courts = cd.courts.filter((t) => t !== "7");
    if (cd.live && cd.live["7"]) delete cd.live["7"];
  }
  cd.nCourts = cd.courts.length;
  if (!cd.live) cd.live = {};
  if (!cd.launched) cd.launched = {};
  return cd;
}

export function courtGender(docOrCd, court) {
  const cd = docOrCd && docOrCd.courts ? docOrCd : ensureConducteur(docOrCd);
  const g = cd.courtGender && cd.courtGender[String(court)];
  return g === "M" || g === "F" ? g : "";
}

export function setCourtGender(doc, court, gender) {
  const cd = ensureConducteur(doc);
  const t = String(court);
  if (!cd.courtGender) cd.courtGender = {};
  if (gender === "M" || gender === "F") cd.courtGender[t] = gender;
  else delete cd.courtGender[t];
  return cd;
}

export function setCourt7(doc, on) {
  const cd = ensureConducteur(doc);
  cd.court7 = !!on;
  return ensureConducteur(doc);
}

export function setCourtCount(doc, n) {
  const cd = ensureConducteur(doc);
  const next = Math.max(1, Math.min(12, Number(n) || 1));
  const old = cd.courts.filter((t) => t !== "7");
  const courts = [];
  for (let i = 0; i < next; i++) courts.push(old[i] || String(i + 1));
  const removed = old.slice(next);
  for (const t of removed) {
    if (cd.live[t]) delete cd.live[t];
  }
  cd.courts = courts;
  if (cd.court7 && !cd.courts.includes("7")) cd.courts.push("7");
  cd.nCourts = cd.courts.length;
  return cd;
}

export function renameCourt(doc, index, name) {
  const cd = ensureConducteur(doc);
  const prev = cd.courts[index];
  const next = String(name || "").trim() || prev;
  if (!prev || prev === next) return cd;
  cd.courts[index] = next;
  if (cd.live[prev]) {
    cd.live[next] = cd.live[prev];
    delete cd.live[prev];
  }
  if (cd.courtGender && cd.courtGender[prev] && !cd.courtGender[next]) {
    cd.courtGender[next] = cd.courtGender[prev];
    delete cd.courtGender[prev];
  }
  return cd;
}

function fac(doc, div) {
  return C.bindDoc(doc, div);
}

function teamBusy(cd, doc, teamId) {
  if (!teamId || teamId === C.BYE) return null;
  for (const [court, live] of Object.entries(cd.live || {})) {
    if (!live) continue;
    if (live.a === teamId || live.b === teamId) return { reason: "playing", court, live };
    if (live.ref === teamId) return { reason: "refereeing", court, live };
  }
  return null;
}

function poolQueue(doc, div) {
  const d = fac(doc, div);
  const out = [];
  const pools = C.poolsOf(d);
  let n = 0;
  for (const p of pools) {
    const matches = C.poolMatches(d, p.id);
    for (const m of matches) {
      n++;
      out.push({
        key: `pool:${div}:${m.id}`,
        phase: "pool",
        div,
        id: m.id,
        order: n,
        label: `Poule ${p.name} · match ${n}`,
        short: `Poule ${p.name}`,
        a: m.a, b: m.b,
        ref: m.ref || null,
        sets: m.s, forfeit: m.forfeit, live: m.live,
        court: m.court || "",
        status: C.scoreOf(m.s, m.forfeit, C.rulesOf(d, "pool")) ? "done" : (m.live ? "live" : "pending"),
      });
    }
  }
  return out;
}

function refTeamOfBracket(d, m, br) {
  const { ref, pick } = effectiveRef(d, m);
  if (pick) return pick;
  if (ref.kind === "team" && ref.teamId) return ref.teamId;
  if ((ref.kind === "gm" || ref.kind === "pm") && br && br.res[ref.n]) {
    const r = br.res[ref.n];
    if (r && r.status === "done") return ref.kind === "gm" ? r.winner : r.loser;
  }
  return null;
}

function bracketQueue(doc, div) {
  const d = fac(doc, div);
  if (isE4(d)) {
    const { res } = resolveE4(d);
    return E4_MATCHES.map((m) => {
      const r = res[m.n];
      const lab = e4Label(m.n);
      return {
        key: `br:${div}:${m.n}`, phase: "bracket", div, id: m.n, order: m.n, label: lab, short: lab,
        a: r.a, b: r.b, ref: null, sets: r.s, forfeit: r.forfeit, court: r.court,
        status: r.status === "done" ? "done" : (r.live ? "live" : (r.status === "ready" ? "ready" : "pending")),
        skip: false, e4: true,
      };
    });
  }
  if (!usesLouis(d)) {
    // fallback: FFvolley order
    const br = C.resolveBracket(d);
    return (br.spec.ORDER || []).map((id) => {
      const r = br.res[id];
      return {
        key: `br:${div}:${id}`,
        phase: "bracket",
        div, id,
        order: id,
        label: `M${id}`,
        short: `M${id}`,
        a: r && r.a, b: r && r.b,
        ref: null,
        sets: r && r.s, forfeit: r && r.forfeit,
        court: (d.bracket.info && d.bracket.info[id] && d.bracket.info[id].court) || "",
        status: r && r.status === "done" ? "done" : (d.bracket.info && d.bracket.info[id] && d.bracket.info[id].live ? "live" : (r && r.status === "bye" ? "bye" : r && r.status === "ready" ? "ready" : "pending")),
        skip: r && (r.status === "bye" || r.status === "void"),
      };
    });
  }
  const spec = louisSpec(d);
  const br = C.resolveBracket(d);
  return spec.matches.map((m) => {
    const r = br.res[m.id] || {};
    const court = matchTerrain(d, m);
    const skip = r.status === "bye" || r.status === "void";
    return {
      key: `br:${div}:${m.id}`,
      phase: "bracket",
      div, id: m.id,
      order: m.id,
      label: (m.title && (m.side === "final" || m.side === "petite")) ? m.title : `M${m.id}`,
      short: (m.title && (m.side === "final" || m.side === "petite")) ? m.title : `M${m.id}`,
      a: r.a, b: r.b,
      ref: refTeamOfBracket(d, m, br),
      refLabel: formatRefLabel(effectiveRef(d, m).ref, null),
      def: m,
      sets: r.s, forfeit: r.forfeit,
      court,
      status: r.status === "done" ? "done" : (d.bracket.info && d.bracket.info[m.id] && d.bracket.info[m.id].live ? "live" : (skip ? "bye" : (r.status === "ready" ? "ready" : "pending"))),
      skip,
    };
  });
}

/** File globale : poules F puis poules H, puis tableau M1 F, M1 H, M2 F, M2 H… */
export function fullQueue(doc) {
  const pools = [...poolQueue(doc, "F"), ...poolQueue(doc, "M")];
  const brF = bracketQueue(doc, "F");
  const brM = bracketQueue(doc, "M");
  const maxN = Math.max(0, ...brF.map((x) => x.id), ...brM.map((x) => x.id));
  const bracket = [];
  for (let n = 1; n <= maxN; n++) {
    const f = brF.find((x) => x.id === n);
    const m = brM.find((x) => x.id === n);
    if (f) bracket.push(f);
    if (m) bracket.push(m);
  }
  let i = 0;
  return [...pools, ...bracket].map((x) => ({ ...x, seq: ++i }));
}

export function matchStateLabel(st) {
  if (st === "live") return "En cours";
  if (st === "done") return "Terminé";
  if (st === "bye") return "Exempt";
  if (st === "ready") return "Prêt";
  return "À venir";
}

export function whyBlocked(doc, item) {
  const cd = ensureConducteur(doc);
  if (!item) return "Aucun match.";
  if (item.skip || item.status === "bye") return "Match exempt (pas de rencontre).";
  if (item.status === "done") return "Match déjà terminé.";
  if (item.status === "live") return "Match déjà en cours.";
  if (!item.a || !item.b || item.a === null || item.b === null) {
    return "Les deux équipes ne sont pas encore connues (en attente d'un résultat précédent).";
  }
  if (item.a === C.BYE || item.b === C.BYE) return "Une équipe est exemptée : pas de match à lancer.";
  const ba = teamBusy(cd, doc, item.a);
  if (ba) return `${teamName(doc, item.div, item.a)} est déjà ${ba.reason === "playing" ? "en train de jouer" : "en train d'arbitrer"} sur le terrain ${ba.court}.`;
  const bb = teamBusy(cd, doc, item.b);
  if (bb) return `${teamName(doc, item.div, item.b)} est déjà ${bb.reason === "playing" ? "en train de jouer" : "en train d'arbitrer"} sur le terrain ${bb.court}.`;
  if (item.ref) {
    const br = teamBusy(cd, doc, item.ref);
    if (br) return `L'arbitre (${teamName(doc, item.div, item.ref)}) est déjà occupé sur le terrain ${br.court}.`;
  }
  return null;
}

function teamName(doc, div, id) {
  if (!id || id === C.BYE) return "exempt";
  return C.callName(fac(doc, div), id);
}

export function isLaunchable(doc, item) {
  return !whyBlocked(doc, item);
}

/** Prochain match dans l'ordre strict, plus le premier lançable si le strict est bloqué. */
export function nextProposal(doc) {
  const q = fullQueue(doc).filter((x) => !x.skip && x.status !== "done" && x.status !== "bye" && x.status !== "live");
  const strict = q[0] || null;
  if (!strict) return { strict: null, launchable: null, blockedReason: "Tous les matchs sont lancés ou terminés.", queue: [] };
  const reason = whyBlocked(doc, strict);
  if (!reason) return { strict, launchable: strict, blockedReason: null, queue: q };
  const launchable = q.find((x) => !whyBlocked(doc, x)) || null;
  return { strict, launchable, blockedReason: reason, queue: q };
}

/** Prochains matchs lançables d'une catégorie, dans l'ordre de la file. */
export function launchableFor(doc, div, limit = 99) {
  return fullQueue(doc)
    .filter((x) => x.div === div && !x.skip && x.status !== "done" && x.status !== "bye" && x.status !== "live" && !whyBlocked(doc, x))
    .slice(0, limit);
}

export function freeCourts(doc, { div, any = true } = {}) {
  const cd = ensureConducteur(doc);
  return cd.courts.filter((t) => {
    if (cd.live[t]) return false;
    if (!any && div && courtGender(cd, t) && courtGender(cd, t) !== div) return false;
    return true;
  });
}

export function isFinalItem(item) {
  if (!item) return false;
  if (item.def && (item.def.side === "final" || item.def.side === "petite")) return item.def.side;
  const lab = String(item.label || item.title || "");
  if (/^finale$/i.test(lab) || item.side === "final") return "final";
  if (/petite finale/i.test(lab) || item.side === "petite") return "petite";
  return null;
}

/** Terrains libres, ordonnés : prévu pour la catégorie, puis terrain 7 / non assigné, puis l'autre genre (aussi proposable). */
export function suggestCourts(doc, item) {
  const cd = ensureConducteur(doc);
  const free = freeCourts(doc);
  if (!item) return free.map((t) => ({ court: t, preferred: false, otherGender: false }));
  const div = item.div;
  const ranked = [];
  const used = new Set();
  const push = (t, flag) => {
    if (!free.includes(t) || used.has(t)) return;
    used.add(t);
    const g = courtGender(cd, t);
    ranked.push({
      court: t,
      preferred: !!flag.preferred,
      otherGender: !!(g && div && g !== div),
      gender: g,
      finalDefault: !!flag.finalDefault,
    });
  };
  const side = isFinalItem(item);
  const e4 = isE4(doc);
  if (side) {
    const fc = e4 ? (E4_FINAL_COURTS[div === "F" ? "F" : "M"]) : FINAL_COURTS;
    const want = side === "petite" ? [fc.petite, fc.final] : [fc.final, fc.petite];
    want.forEach((t) => push(t, { preferred: true, finalDefault: true }));
  }
  if (item.court) push(String(item.court), { preferred: true });
  free.filter((t) => courtGender(cd, t) === div).forEach((t) => push(t, { preferred: true }));
  free.filter((t) => !courtGender(cd, t)).forEach((t) => push(t, { preferred: true }));
  if (!e4) free.filter((t) => courtGender(cd, t) && courtGender(cd, t) !== div).forEach((t) => push(t, { preferred: false }));
  return e4 ? ranked.filter((x) => courtFitsDiv(doc, x.court, div)) : ranked;
}

export function courtSnapshot(doc) {
  const cd = ensureConducteur(doc);
  const q = fullQueue(doc);
  return cd.courts.map((t) => {
    const live = cd.live[t];
    let item = null;
    if (live) item = q.find((x) => x.key === live.key) || live;
    return {
      court: t,
      state: live ? "live" : "free",
      item,
      gender: courtGender(cd, t),
      optional: t === "7",
    };
  });
}

export function suggestCourt(doc, item) {
  const list = suggestCourts(doc, item);
  if (item && item.court) {
    const hit = list.find((x) => x.court === String(item.court));
    if (hit) return hit.court;
  }
  return (list[0] && list[0].court) || null;
}

export function launchMatch(doc, item, court) {
  const cd = ensureConducteur(doc);
  const t = String(court || suggestCourt(doc, item) || "");
  if (!t) return { ok: false, error: "Aucun terrain libre." };
  if (!cd.courts.includes(t)) return { ok: false, error: "Terrain inconnu." };
  if (cd.live[t]) return { ok: false, error: `Le terrain ${t} est déjà occupé.` };
  // On peut lancer n'importe quel match sur n'importe quel terrain libre, quel que soit le genre.
  const reason = whyBlocked(doc, item);
  if (reason) return { ok: false, error: reason };
  cd.live[t] = {
    key: item.key, phase: item.phase, div: item.div, id: item.id,
    a: item.a, b: item.b, ref: item.ref || null,
    label: item.label, started: Date.now(),
  };
  cd.launched[item.key] = { court: t, at: Date.now() };
  assignCourtToMatch(doc, item, t, true);
  return { ok: true, court: t };
}

function assignCourtToMatch(doc, item, court, live) {
  const d = fac(doc, item.div);
  if (item.phase === "pool") {
    const m = d.matches[item.id];
    if (m) { m.court = court; m.live = !!live; }
  } else {
    if (!d.bracket.info) d.bracket.info = {};
    if (!d.bracket.info[item.id]) d.bracket.info[item.id] = {};
    d.bracket.info[item.id].court = court;
    d.bracket.info[item.id].live = !!live;
    if (usesLouis(d) && !isE4(d)) setLouisTerrain(d, item.id, court);
  }
}

export function finishMatch(doc, itemOrKey, { scoresOk } = {}) {
  const cd = ensureConducteur(doc);
  const key = typeof itemOrKey === "string" ? itemOrKey : itemOrKey.key;
  let court = null;
  for (const [t, live] of Object.entries(cd.live)) {
    if (live && live.key === key) { court = t; delete cd.live[t]; break; }
  }
  const q = fullQueue(doc);
  const item = q.find((x) => x.key === key);
  if (item) assignCourtToMatch(doc, item, item.court || court || "", false);
  const proposal = nextProposal(doc);
  let next = proposal.launchable;
  let e4NoFit = false;
  if (court && isE4(doc)) {
    // Étape 4 : le match proposé doit pouvoir jouer sur ce terrain (même genre, ou terrain 7).
    const fit = proposal.queue.find((x) => courtFitsDiv(doc, court, x.div) && !whyBlocked(doc, x));
    if (!fit) e4NoFit = true;
    next = fit || null;
  }
  const alert = court ? {
    court,
    next,
    strict: proposal.strict,
    blockedReason: proposal.blockedReason,
    text: next
      ? `Terrain ${court} libre → lancer ${next.label} (${teamName(doc, next.div, next.a)} vs ${teamName(doc, next.div, next.b)}${next.ref ? `, arbitre : ${teamName(doc, next.div, next.ref)}` : next.refLabel ? `, ${next.refLabel}` : ""})`
      : (e4NoFit
        ? `Terrain ${court} libre. Aucun match ${courtGender(doc, court) === "F" ? "femmes" : "hommes"} prêt à lancer sur ce terrain.`
        : (proposal.strict
        ? `Terrain ${court} libre. ${proposal.strict.label} est le prochain dans l'ordre, mais ${proposal.blockedReason}`
        : `Terrain ${court} libre. Tous les matchs sont lancés ou terminés.`)),
  } : null;
  return { ok: true, court, alert, proposal };
}

export function finishOnCourt(doc, court) {
  const cd = ensureConducteur(doc);
  const live = cd.live[court];
  if (!live) return { ok: false, error: "Ce terrain est déjà libre." };
  return finishMatch(doc, live.key);
}

export function alertText(doc, alert) {
  return alert && alert.text ? alert.text : "";
}

export function describeItem(doc, item) {
  if (!item) return "";
  const a = teamName(doc, item.div, item.a);
  const b = teamName(doc, item.div, item.b);
  const sex = item.div === "F" ? "F" : "H";
  return `${item.label} (${sex}) : ${a} vs ${b}`;
}
