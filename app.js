import * as C from "./core.mjs";
import { LIVE_API } from "./live-config.mjs";
import { seedDatabase } from "./joueurs-seed.mjs";
import * as Louis from "./louis-brackets.mjs";
import * as Conducteur from "./conducteur.mjs";
import * as Gen from "./classement-general.mjs";
import * as Plan from "./plan-site.mjs";
import * as Stats from "./stats-data.mjs";
import * as Estime from "./estime.mjs";
import * as Official from "./classements-data.mjs";
import * as Etape4 from "./etape4.mjs";
import * as E4B from "./e4bracket.mjs";

const $app = document.getElementById("app");
const $sheet = document.getElementById("sheet");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const VER = "v9";
const PREV_VERS = ["v8", "v7", "v6", "v5"];

const MQ_FLAG = `<svg class="mq-flag" viewBox="0 0 30 20" aria-hidden="true" focusable="false"><rect width="30" height="10" fill="#1a7a38"/><rect y="10" width="30" height="10" fill="#141414"/><polygon points="0,0 12,10 0,20" fill="#c4161c"/></svg>`;
const MQ_BAR = `<div class="mq-bar" aria-hidden="true"><svg viewBox="0 0 90 20" preserveAspectRatio="none" focusable="false"><rect width="90" height="10" fill="#1a7a38"/><rect y="10" width="90" height="10" fill="#141414"/><polygon points="0,0 28,10 0,20" fill="#c4161c"/></svg></div>`;
const COLIBRI_SVG = `<img class="colibri" src="/colibri.svg" alt="" width="200" height="144" aria-hidden="true">`;
function brandMark(href) {
  const logo = `<img src="/lmvb-logo.svg" alt="Ligue de Martinique de Beach-Volley" class="logo">`;
  const inner = `${logo}${MQ_FLAG}`;
  return href === false ? `<span class="brand">${inner}</span>` : `<a href="${href || "/"}" class="brand" title="LMBV · Martinique">${inner}</a>`;
}
const IDX = `lmbv:${VER}:index`, KEY = (id) => `lmbv:${VER}:t:${id}`, PDB = `lmbv:${VER}:players`;
const CODE_KEY = "lmbv:organiser-code";
const readJson = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
function normalizeDoc(d) {
  if (!d) return d;
  C.ensureDivisions(d);
  d.version = 9;
  return d;
}
function isDraft(d) {
  if (!d || !d.meta) return false;
  return d.meta.livePublic === false || d.meta.status === "brouillon";
}


// ---------------- Stockage local (sauvegarde automatique) ----------------
const store = {
  index() {
    try {
      const cur = JSON.parse(localStorage.getItem(IDX));
      if (Array.isArray(cur)) return cur;
    } catch {}
    for (const prev of PREV_VERS) {
      const old = readJson(`lmbv:${prev}:index`);
      if (Array.isArray(old) && old.length) {
        old.forEach((t) => {
          const d = readJson(`lmbv:${prev}:t:${t.id}`);
          if (d) localStorage.setItem(KEY(d.id), JSON.stringify(normalizeDoc(d)));
        });
        localStorage.setItem(IDX, JSON.stringify(old));
        return old;
      }
    }
    return [];
  },
  load(id) { try { return normalizeDoc(JSON.parse(localStorage.getItem(KEY(id)))); } catch { return null; } },
  save(doc) {
    doc.meta.updated = Date.now();
    localStorage.setItem(KEY(doc.id), JSON.stringify(doc));
    const idx = store.index().filter((x) => x.id !== doc.id);
    const counts = C.divCounts(doc);
    idx.push({ id: doc.id, name: doc.meta.name, category: "Masculin / Féminin", date: doc.meta.date, updated: doc.meta.updated, teams: counts.F + counts.M, teamsF: counts.F, teamsM: counts.M });
    localStorage.setItem(IDX, JSON.stringify(idx));
  },
  remove(id) { localStorage.removeItem(KEY(id)); localStorage.setItem(IDX, JSON.stringify(store.index().filter((x) => x.id !== id))); },
  clearAll() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k !== CODE_KEY && (k.startsWith("lmbv:") || k === "bv-martinique")) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  },
};

// Annuaire : chargé depuis le stockage. La liste officielle n'est injectée
// que si aucune base n'existe encore, pour ne jamais écraser une modification.
const annuaire = {
  load() {
    try {
      const raw = localStorage.getItem(PDB);
      if (raw !== null) {
        const db = JSON.parse(raw);
        if (db && typeof db.players === "object") {
          if (db.pairs) { delete db.pairs; this.save(db); }
          return this.clean(db);
        }
      }
    } catch {}
    for (const prev of PREV_VERS) {
      const old = readJson(`lmbv:${prev}:players`);
      if (old && typeof old.players === "object" && Object.keys(old.players).length) {
        const db = { players: old.players, seededFrom: old.seededFrom, userTouched: old.userTouched, migratedFrom: prev };
        this.save(db);
        return db;
      }
    }
    const db = seedDatabase();
    this.save(db);
    return db;
  },
  save(db) { localStorage.setItem(PDB, JSON.stringify(db)); if (db && db.players) C.setPlayerDirectory(db.players); },
  clean(db) {
    if (!db || !db.players) return db;
    let changed = false;
    const ph = db.players["f-valurta-partenaire"];
    if (!db.players["f-brunel-jennifer"]) {
      const named = ph && ((ph.nom || "") + (ph.prenom || "")).trim();
      db.players["f-brunel-jennifer"] = named
        ? { ...ph, id: "f-brunel-jennifer", category: "F", flag: "" }
        : { id: "f-brunel-jennifer", nom: "Brunel", prenom: "Jennifer", category: "F", flag: "" };
      changed = true;
    }
    if (ph) { delete db.players["f-valurta-partenaire"]; changed = true; }
    for (const p of Object.values(db.players)) {
      if (p && p.flag) { p.flag = ""; changed = true; }
    }
    if (changed) this.save(db);
    C.setPlayerDirectory(db.players || {});
    return db;
  },
};
const personName = (p) => {
  if (!p) return "-";
  const n = [p.prenom, p.nom].filter(Boolean).join(" ").trim();
  return n || "à confirmer";
};
const pairLabel = (db, b) => {
  if (!b) return "-";
  if (b.short) return b.short;
  return `${personName(db.players[b.a])} / ${personName(db.players[b.b])}`;
};

const catCode = (label) => (label === "Masculin" ? "M" : label === "Mixte" ? null : "F");

// Recherche insensible aux accents et à la casse (Véronique se trouve avec « vero »).
const fold = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const textMatches = (q, ...parts) => {
  const f = fold(q);
  if (!f) return true;
  return parts.some((p) => fold(p).includes(f));
};
const playerSearch = (p) => [p?.nom, p?.prenom, personName(p)].filter(Boolean).join(" ");
const pairSearch = (db, b) => [pairLabel(db, b), playerSearch(db.players[b?.a]), playerSearch(db.players[b?.b])].join(" ");

function comboHTML({ name = "", id = "", value = "", placeholder = "Rechercher…", options = [], blank = "", dataCh = "", attrs = "", cls = "grow" }) {
  const selected = options.find((o) => o.value === value);
  const shown = selected ? selected.label : "";
  const items = (blank ? [{ value: "", label: blank, search: "" }] : []).concat(options).map((o) =>
    `<li role="option" data-value="${esc(o.value)}" data-label="${esc(o.label)}" data-search="${esc(o.search || o.label)}" ${o.value === value ? "aria-selected=\"true\"" : ""} ${o.disabled ? "aria-disabled=\"true\"" : ""}>${esc(o.label)}</li>`
  ).join("");
  const hidden = `<input type="hidden" ${name ? `name="${esc(name)}"` : ""} ${id ? `id="${esc(id)}"` : ""} value="${esc(value)}" ${dataCh ? `data-ch="${esc(dataCh)}"` : ""} ${attrs}>`;
  return `<div class="combo ${cls}"><div class="combo-wrap">${hidden}<input type="text" class="combo-q" role="combobox" aria-expanded="false" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="${esc(placeholder)}" value="${esc(shown)}" aria-label="${esc(placeholder)}"></div><ul class="combo-list" role="listbox" hidden>${items}</ul></div>`;
}
function comboFilter(combo, q) {
  const list = combo.querySelector(".combo-list");
  let n = 0, first = null;
  list.querySelectorAll("[role=option]").forEach((li) => {
    const ok = textMatches(q, li.dataset.search, li.dataset.label);
    const blocked = li.getAttribute("aria-disabled") === "true";
    li.hidden = !ok;
    li.classList.remove("on");
    if (ok && !blocked) { n++; if (!first) first = li; }
  });
  if (first) first.classList.add("on");
  let empty = list.querySelector(".combo-empty");
  if (!empty) {
    empty = document.createElement("li");
    empty.className = "combo-empty";
    empty.textContent = "Aucun résultat";
    empty.setAttribute("role", "presentation");
    list.appendChild(empty);
  }
  empty.hidden = n > 0;
}
function comboClose(combo, restore) {
  if (!combo) return;
  const q = combo.querySelector(".combo-q");
  const hidden = combo.querySelector("input[type=hidden]");
  const list = combo.querySelector(".combo-list");
  combo.classList.remove("open");
  if (list) list.hidden = true;
  if (q) q.setAttribute("aria-expanded", "false");
  if (restore && q && hidden) {
    const sel = [...(list?.querySelectorAll("[role=option]") || [])].find((li) => li.dataset.value === hidden.value);
    q.value = sel ? sel.dataset.label : "";
  }
}
function comboOpen(combo, keepQuery) {
  const q = combo.querySelector(".combo-q");
  const list = combo.querySelector(".combo-list");
  document.querySelectorAll(".combo.open").forEach((c) => { if (c !== combo) comboClose(c, true); });
  combo.classList.add("open");
  list.hidden = false;
  q.setAttribute("aria-expanded", "true");
  comboFilter(combo, keepQuery ? q.value : "");
  if (!keepQuery) { q.value = ""; comboFilter(combo, ""); }
}
function comboPick(combo, li) {
  if (!li || li.getAttribute("aria-disabled") === "true" || li.classList.contains("combo-empty") || li.hidden) return;
  const hidden = combo.querySelector("input[type=hidden]");
  const q = combo.querySelector(".combo-q");
  hidden.value = li.dataset.value;
  q.value = li.dataset.label || "";
  comboClose(combo, false);
  if (hidden.dataset.ch) hidden.dispatchEvent(new Event("change", { bubbles: true }));
}
function comboMove(combo, dir) {
  const vis = [...combo.querySelectorAll("[role=option]")].filter((li) => !li.hidden && li.getAttribute("aria-disabled") !== "true");
  if (!vis.length) return;
  const i = vis.findIndex((li) => li.classList.contains("on"));
  vis.forEach((li) => li.classList.remove("on"));
  const next = vis[Math.max(0, Math.min(vis.length - 1, (i < 0 ? (dir > 0 ? 0 : vis.length - 1) : i + dir)))];
  next.classList.add("on");
  next.scrollIntoView({ block: "nearest" });
}
function filterAnnuaire(q) {
  ui.annuaireQ = q;
  document.querySelectorAll("[data-annuaire-item]").forEach((li) => {
    li.hidden = !textMatches(q, li.dataset.search, li.textContent);
  });
}


let doc = null;          // tournoi ouvert
let readOnly = false;    // vue publique
let ui = { tab: "inscriptions", div: "M", zoom: 1, armed: null, print: null, savedAt: 0, openPath: null, editPair: null, confirm: null };
let undoStack = [];

function cur(d = doc, key = ui.div) {
  if (!d) return null;
  return C.bindDoc(d, key || "M");
}
function pushUndo(label, key) {
  if (!doc) return;
  // Même match retouché dans la foulée (case A puis case B, ou correction) : un seul Annuler qui revient à l'état d'avant
  const last = undoStack[undoStack.length - 1];
  if (key && last && last.key === key && !last.closed && Date.now() - last.at < 120000) { last.at = Date.now(); if (label) { last.label = label; last.closed = true; } return; }
  undoStack.push({ label: label || "Modification", snap: JSON.parse(JSON.stringify(doc)), at: Date.now(), key, closed: !key || !!label });
  if (undoStack.length > 12) undoStack.shift();
}
function undoLast() {
  const u = undoStack.pop();
  if (!u || !doc) return toast("Rien à annuler");
  const snap = u.snap;
  Object.keys(doc).forEach((k) => delete doc[k]);
  Object.assign(doc, snap);
  store.save(doc);
  ui.savedAt = Date.now();
  schedulePush();
  toast("Modification annulée");
  render();
}
function commit(fn, opts = {}) {
  if (readOnly || !doc) return;
  if (opts.undo || opts.undoKey) pushUndo(opts.undo, opts.undoKey);
  fn(cur());
  C.applyGeneralForfeits(cur());
  maybeFreeCourts();
  store.save(doc);
  ui.savedAt = Date.now();
  schedulePush();
  if (opts.undo) toast(/effacé|corrigé$/.test(opts.undo) ? opts.undo : opts.undo + " enregistré", { label: "Annuler", fn: undoLast });
  if (!opts.silent) render();
  else updateSaveBadge();
}
function toast(msg, act) {
  // un seul toast à la fois : le bouton Annuler visible correspond toujours à la dernière action
  document.querySelectorAll(".toast").forEach((x) => x.remove());
  const t = document.createElement("div"); t.className = "toast";
  t.append(document.createTextNode(msg));
  if (act && act.fn) {
    const b = document.createElement("button");
    b.className = "toast-act";
    b.type = "button";
    b.textContent = act.label || "Annuler";
    b.addEventListener("click", () => { t.remove(); act.fn(); });
    t.appendChild(b);
    setTimeout(() => t.remove(), 8000);
  } else {
    setTimeout(() => t.remove(), 2200);
  }
  document.body.appendChild(t);
}
function tabUrl(tab = ui.tab, div = ui.div) {
  if (ui.page === "live" && doc) return `/live/${doc.id}#/${tab}/${div}`;
  if (readOnly && location.hash.startsWith("#/r/")) return location.hash.replace(/^(#\/r\/[^/]+).*/, `$1/${tab}/${div}`);
  return `#/t/${doc.id}/${tab}/${div}`;
}
function formatRules(d, phase = "pool") {
  const r = C.rulesOf(d, phase);
  return r.winSets === 2 ? `2 sets gagnants de ${r.points} pts, 3e set en ${r.tieBreak} pts` : `1 set de ${r.points} points`;
}
function hasProgress(d = cur()) {
  if (!d) return false;
  const poolPlayed = Object.values(d.matches || {}).some((m) => C.scoreOf(m.s, m.forfeit, C.rulesOf(d, "pool")));
  const brPlayed = Object.values((d.bracket && d.bracket.results) || {}).some((r) => r && (r.s || r.forfeit));
  return poolPlayed || brPlayed;
}
function resizeBracketPreserving(d) {
  const kept = C.harvestBracketResults(d);
  const size = C.sizeOf(d);
  const seeds = (d.bracket.seeds || []).filter((s) => s && d.teams[s]);
  d.bracket.seeds = Array.from({ length: Math.max(size, Louis.usesLouis(d) ? Louis.louisCapacity(d) : 0) }, (_, i) => seeds[i] || null);
  const r = C.reapplyBracketResults(d, kept);
  return { kept: r.kept, dropped: r.dropped, size };
}
function removeTeamAndResize(d, teamId) {
  const t = d.teams[teamId];
  if (t && t.pairId) deleteInscription(d, t.pairId);
  else if (t) {
    delete d.teams[teamId];
    for (const [mid, m] of Object.entries(d.matches || {})) if (m.a === teamId || m.b === teamId) delete d.matches[mid];
    d.bracket.seeds = (d.bracket.seeds || []).map((s) => (s === teamId ? null : s));
  }
  const n = C.pairsOf(d).length || C.teamsOf(d).length;
  if (d.bracket.nTeams && d.bracket.nTeams > n) d.bracket.nTeams = n || null;
  return resizeBracketPreserving(d);
}
function previewGeneralForfeit(teamId) {
  const d = cur(), team = d.teams[teamId];
  if (!team) return;
  const poolLeft = Object.values(d.matches || {}).filter((m) => (m.a === teamId || m.b === teamId) && !C.scoreOf(m.s, m.forfeit, C.rulesOf(d, "pool"))).length;
  const poolDone = Object.values(d.matches || {}).filter((m) => (m.a === teamId || m.b === teamId) && C.scoreOf(m.s, m.forfeit, C.rulesOf(d, "pool"))).length;
  ui.confirm = {
    title: "Forfait général ?",
    lines: [
      `<b>${esc(team.name)}</b> perd par forfait tous les matchs qu'il lui reste à jouer (${esc(C.divLabel(ui.div))}).`,
      poolDone ? `${poolDone} match${poolDone > 1 ? "s" : ""} de poule déjà joué${poolDone > 1 ? "s" : ""} : conservé${poolDone > 1 ? "s" : ""}.` : "Aucun match de poule déjà joué à conserver.",
      poolLeft ? `${poolLeft} match${poolLeft > 1 ? "s" : ""} de poule restant${poolLeft > 1 ? "s" : ""} : forfait.` : "Aucun match de poule restant.",
      "Sur le tableau, chaque rencontre encore à jouer (et celles qui se présenteront ensuite) sera perdue par forfait. L'adversaire avance.",
      "Tu peux tout rétablir juste après avec Annuler.",
    ],
    ok: "Confirmer le forfait général",
    apply: () => commit((view) => { if (view.teams[teamId]) view.teams[teamId].generalForfeit = true; C.applyGeneralForfeits(view); }, { undo: "Forfait général" }),
  };
  render();
}
function previewTeamRemoval(teamId) {
  const d = cur();
  const team = d.teams[teamId];
  if (!team) return;
  const oldSize = C.sizeOf(d);
  const oldN = C.nTeamsOf(d);
  const poolMs = Object.values(d.matches || {}).filter((m) => m.a === teamId || m.b === teamId);
  const poolPlayed = poolMs.filter((m) => C.scoreOf(m.s, m.forfeit, C.rulesOf(d, "pool"))).length;
  const br = C.resolveBracket(d);
  const brInvolving = br.spec.ORDER.filter((m) => {
    const r = br.res[m];
    return r && (r.a === teamId || r.b === teamId) && r.status === "done";
  }).length;
  const cloneRaw = JSON.parse(JSON.stringify(doc));
  const x = C.bindDoc(cloneRaw, ui.div);
  const resized = removeTeamAndResize(x, teamId);
  const lines = [
    `<b>${esc(team.name)}</b> sera retirée du tableau ${esc(C.divLabel(ui.div))}.`,
    `Équipes : ${oldN} → ${C.nTeamsOf(x)}. Tableau : ${oldSize} → ${C.sizeOf(x)} places (exemptions réattribuées automatiquement).`,
  ];
  if (poolMs.length) lines.push(`${poolMs.length} match${poolMs.length > 1 ? "s" : ""} de poule contre cette équipe ${poolPlayed ? `(dont ${poolPlayed} déjà joué${poolPlayed > 1 ? "s" : ""}) ` : ""}seront retirés. Les autres résultats de poule sont conservés.`);
  if (resized.kept || resized.dropped || brInvolving) {
    lines.push(`Résultats du tableau : ${resized.kept} conservé${resized.kept > 1 ? "s" : ""} (mêmes adversaires), ${resized.dropped + brInvolving} ne pourr${resized.dropped + brInvolving > 1 ? "ont" : "a"} pas l'être.`);
  } else {
    lines.push("Aucun résultat de tableau à préserver.");
  }
  ui.confirm = {
    title: "Retirer cette équipe ?",
    lines,
    ok: "Confirmer le retrait",
    apply: () => commit((view) => { removeTeamAndResize(view, teamId); ui.editPair = null; }, { undo: "Retrait d'équipe" }),
  };
  render();
}
function confirmBox() {
  const c = ui.confirm;
  if (!c) return "";
  return `<div class="confirm-overlay" role="dialog" aria-modal="true"><div class="card confirm-box">
    <h2>${esc(c.title)}</h2>
    <ul class="preview-list">${c.lines.map((l) => `<li>${l}</li>`).join("")}</ul>
    <div class="row mt"><button class="b sec" type="button" data-act="confirm-cancel">Annuler</button><button class="b danger" type="button" data-act="confirm-ok">${esc(c.ok || "Confirmer")}</button></div>
  </div></div>`;
}

// ---------------- Direct en ligne (Function + Blobs) ----------------
const getCode = () => { try { return localStorage.getItem(CODE_KEY) || ""; } catch { return ""; } };
const setCode = (c) => { try { if (c) localStorage.setItem(CODE_KEY, c.trim()); else localStorage.removeItem(CODE_KEY); } catch {} };
// Serveur du direct : vide = même origine (Netlify) ; sinon URL du Worker (hébergement gratuit GitHub Pages).
const API_BASE = (LIVE_API && !/\.netlify\.app$/.test(location.hostname)) ? String(LIVE_API).replace(/\/+$/, "") : "";
async function rawApi(url, { method = "GET", body, code, headers: extraHeaders } = {}) {
  const headers = { accept: "application/json", ...(extraHeaders || {}) };
  if (body != null) headers["content-type"] = "application/json";
  const c = code !== undefined ? code : getCode();
  if (c) headers["x-organiser-code"] = c;
  const res = await fetch(API_BASE + url, { method, headers, body: body != null ? JSON.stringify(body) : undefined, cache: "no-store" });
  if (res.status === 304) return { ok: true, status: 304, data: null, etag: res.headers.get("etag") || "" };
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data, etag: res.headers.get("etag") || "" };
}
async function api(path, opts) { return rawApi(`/api/live${path}`, opts); }

const DEFAULT_SECTIONS = { general: true, etape1: true, etape2: true, etape3: true, etape4: true, reglement: true, calendrier: true, live: true, plan: true, stats: true };
const SECTION_LABELS = { general: "Classement général", etape1: "Étape 1", etape2: "Étape 2", etape3: "Étape 3", etape4: "Étape 4", reglement: "Règlement & charte", calendrier: "Calendrier", live: "Direct", plan: "Plan du site", stats: "Statistiques" };
let site = { open: true, sections: { ...DEFAULT_SECTIONS }, content: null, loaded: false, asOrganiser: false, maintenance: false };

async function fetchSite() {
  try {
    const { status, data } = await rawApi("/api/public?t=" + Date.now());
    const open = data && data.open !== false;
    site = {
      open,
      sections: { ...DEFAULT_SECTIONS, ...((data && data.sections) || {}) },
      content: (data && data.content) || null,
      loaded: true,
      asOrganiser: !!(data && data.asOrganiser),
      maintenance: !!(data && (data.maintenance || data.open === false)),
      updated: (data && data.updated) || 0,
      offline: false,
    };
    if (status === 403 && data && data.open === false) site.maintenance = true;
    if (!site.content) site.content = Official.publicPayload();
  } catch {
    site = { ...site, loaded: true, offline: true, open: true, content: site.content || Official.publicPayload() };
  }
  return site;
}
function publicLocked() { return site.maintenance && !site.asOrganiser; }
function sectionOn(key) { return site.asOrganiser || (site.open && site.sections[key] !== false); }
async function saveAccess(patch) {
  const body = { open: "open" in patch ? patch.open : site.open, sections: { ...site.sections, ...(patch.sections || {}) } };
  const { ok, status, data } = await rawApi("/api/public", { method: "PUT", body });
  if (status === 401) { ui.cloud = "auth"; toast("Code organisateur refusé"); render(); return false; }
  if (!ok) { toast("Enregistrement impossible"); return false; }
  site.open = data.open !== false;
  site.sections = { ...DEFAULT_SECTIONS, ...(data.sections || {}) };
  site.content = data.content || site.content;
  site.asOrganiser = true;
  site.maintenance = !site.open;
  site.updated = data.updated || Date.now();
  toast(site.open ? "Accès public activé" : "Site en maintenance pour le public");
  render();
  return true;
}
let pushTimer = null, pollTimer = null;
// Synchronisation entre appareils organisateurs : fusion à trois voies (base = dernier état connu du serveur).
let syncBase = null, pushing = false, orgaPollTimer = null, orgaStale = false;
const jsonEq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isPlainObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const isAtomic = (x) => isPlainObj(x) && "started" in x && "key" in x;
function merge3(base, local, remote) {
  if (jsonEq(local, base)) return structuredClone(remote);
  if (jsonEq(remote, base) || jsonEq(remote, local)) return structuredClone(local);
  if (isPlainObj(local) && isPlainObj(remote) && !isAtomic(local) && !isAtomic(remote)) {
    const b = isPlainObj(base) ? base : {};
    const out = {};
    for (const k of new Set([...Object.keys(b), ...Object.keys(local), ...Object.keys(remote)])) {
      const inB = k in b, inL = k in local, inR = k in remote;
      if (!inL && !inR) continue;
      if (!inL) { if (inB && jsonEq(b[k], remote[k])) continue; out[k] = structuredClone(remote[k]); continue; }
      if (!inR) { if (inB && jsonEq(b[k], local[k])) continue; out[k] = structuredClone(local[k]); continue; }
      out[k] = merge3(inB ? b[k] : undefined, local[k], remote[k]);
    }
    return out;
  }
  return structuredClone(local);
}
function isEditing() {
  const a = document.activeElement;
  return !!(a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) || !!document.querySelector("#sheet:not(.hidden)");
}
function adoptMerged(merged) {
  doc = normalizeDoc(merged);
  store.save(doc);
  if (isEditing()) orgaStale = true; else render();
}
function stopOrgaPoll() { if (orgaPollTimer) { clearInterval(orgaPollTimer); orgaPollTimer = null; } }
function startOrgaPoll(id) {
  stopOrgaPoll();
  const tick = async () => {
    if (readOnly || !doc || doc.id !== id || !getCode() || pushing || pushTimer || !syncBase) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (orgaStale && !isEditing()) { orgaStale = false; render(); }
    try {
      const { ok, data } = await api("/" + encodeURIComponent(id));
      if (!ok || !data || !data.doc || pushing || pushTimer || !doc || doc.id !== id) return;
      if (jsonEq(data.doc, syncBase)) return;
      const merged = merge3(syncBase, doc, data.doc);
      syncBase = data.doc;
      const needPush = !jsonEq(merged, data.doc);
      adoptMerged(merged);
      if (needPush) schedulePush();
    } catch {}
  };
  orgaPollTimer = setInterval(tick, 8000);
}
function schedulePush() {
  if (readOnly || !doc || !getCode()) return;
  ui.cloud = "pending";
  updateSaveBadge();
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushDoc, 450);
}
async function pushDoc() {
  pushTimer = null;
  if (!doc || !getCode()) return;
  if (pushing) { pushTimer = setTimeout(pushDoc, 600); return; }
  pushing = true;
  ui.cloud = "pending";
  let merged = false;
  try {
    const id = doc.id;
    if (syncBase) {
      const g = await api("/" + encodeURIComponent(id));
      if (g.ok && g.data && g.data.doc && doc && doc.id === id && !jsonEq(g.data.doc, syncBase)) {
        const m = merge3(syncBase, doc, g.data.doc);
        doc = normalizeDoc(m); store.save(doc); merged = true;
      }
    }
    const sent = structuredClone(doc);
    const { ok, status, data } = await api("/" + encodeURIComponent(id), { method: "PUT", body: { doc: sent } });
    if (status === 401) { ui.cloud = "auth"; ui.codeOk = false; }
    else if (ok) {
      ui.cloud = "ok"; ui.cloudAt = Date.now(); ui.codeOk = true;
      if (data && data.updated) sent.meta.updated = data.updated;
      sent.id = id;
      syncBase = sent;
    }
    else ui.cloud = "err";
  } catch { ui.cloud = "offline"; }
  pushing = false;
  if (merged) { if (isEditing()) orgaStale = true; else render(); }
  updateSaveBadge();
}
function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
function docStamp(d) {
  if (!d) return "";
  const parts = [Number(d.meta && d.meta.updated) || 0];
  const slices = d.divisions ? [d.divisions.F, d.divisions.M] : [d];
  for (const s of slices) {
    if (!s) continue;
    for (const [id, m] of Object.entries(s.matches || {})) {
      parts.push("p", id, m.live ? 1 : 0, JSON.stringify(m.s || []), m.forfeit || "", m.doneAt || 0);
    }
    for (const [id, r] of Object.entries((s.bracket && s.bracket.e4res) || {})) {
      parts.push("e", id, r && r.a, r && r.b, JSON.stringify(r && r.s || []), (r && r.forfeit) || "", (r && r.doneAt) || 0);
    }
    for (const [id, r] of Object.entries((s.bracket && s.bracket.info) || {})) {
      if (r && (r.live || r.court)) parts.push("i", id, r.live ? 1 : 0, r.court || "");
    }
    for (const [id, r] of Object.entries((s.bracket && s.bracket.results) || {})) {
      parts.push("b", id, JSON.stringify(r && r.s || []), (r && r.forfeit) || "", (r && r.doneAt) || 0);
    }
  }
  return parts.join("\t");
}
let lastStamp = "";
let pollEtag = "";
let pollVisBound = false;
function startPoll(id) {
  stopPoll();
  lastStamp = docStamp(doc);
  const tick = async () => {
    if (!readOnly) return;
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const headers = {};
      if (pollEtag) headers["If-None-Match"] = pollEtag;
      const { ok, data, status, etag } = await api("/" + encodeURIComponent(id), { headers });
      if (status === 304) return;
      if (etag) pollEtag = etag;
      if (!ok || !data || !data.doc) return;
      const stamp = docStamp(data.doc);
      if (stamp !== lastStamp) {
        lastStamp = stamp;
        doc = normalizeDoc(data.doc);
        render();
      }
    } catch {}
  };
  tick();
  pollTimer = setInterval(tick, 15000);
  if (!pollVisBound) {
    pollVisBound = true;
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && pollTimer) tick();
    });
  }
}
function liveUrl(id) { return `${location.origin}/live/${encodeURIComponent(id)}`; }
function parseRoute() {
  const path = (location.pathname.replace(/\/+$/, "") || "/");
  const hash = location.hash.replace(/^#\/?/, "");
  const q = new URLSearchParams(location.search);
  if (path === "/live" || path.startsWith("/live/")) {
    const parts = path.split("/").filter(Boolean);
    const hp = hash.split("/").filter(Boolean);
    const tabCand = (hp[0] || "").replace(/^#/, "");
    const tab = ["poules", "tableau", "classement", "documents", "modalites", "reglement", "conducteur"].includes(tabCand) ? tabCand : "poules";
    const div = hp[1] === "F" || hp[1] === "M" ? hp[1] : "";
    return { kind: "live", id: parts[1] || "", tab, div };
  }
  if (q.has("live")) return { kind: "live", id: q.get("live") || "", tab: "poules", div: "" };
  const parts = path.split("/").filter(Boolean);
  const root = parts[0] || "";
  const [kind, a, b, c] = hash.split("/");
  const hashRoute = () => {
    if (kind === "classement") return { kind: "classement", a: a || "general", div: b === "F" || b === "M" ? b : "" };
    if (kind === "calendrier") return { kind: "calendrier" };
    if (kind === "reglement") return { kind: "reglement" };
    if (kind === "orga") return { kind: "orga" };
    if (kind === "t") return { kind: "t", a, b, div: c === "F" || c === "M" ? c : "" };
    if (kind === "joueurs") return { kind: "joueurs" };
    if (kind === "stats") return { kind: "stats", div: a === "F" || a === "M" ? a : "" };
    if (kind === "fiche" || kind === "joueur") return { kind: "fiche", id: a || "" };
    if (kind === "r") return { kind: "r", a, b, div: c === "F" || c === "M" ? c : "" };
    return null;
  };
  if (root === "tournoi" || root === "tournois") {
    const dest = "/classement/" + (parts.slice(1).join("/") || "");
    if (typeof history !== "undefined") history.replaceState(null, "", dest.replace(/\/+$/, "") || "/classement");
    return { kind: "classement", a: parts[1] || a || "general", div: parts[2] || (b === "F" || b === "M" ? b : "") };
  }
  if (root === "classement") return { kind: "classement", a: parts[1] || a || "general", div: parts[2] || (b === "F" || b === "M" ? b : "") };
  if (root === "etape-4" || root === "etape4") return { kind: "etape4", div: parts[1] === "F" || parts[1] === "M" ? parts[1] : "" };
  if (root === "calendrier") return { kind: "calendrier" };
  if (root === "reglement") return { kind: "reglement" };
  if (root === "plan") return { kind: "plan" };
  if (root === "stats") {
    if (parts[1] === "joueur" && parts[2]) return { kind: "fiche", id: parts[2] };
    const div = parts[1] === "F" || parts[1] === "M" ? parts[1] : "";
    return { kind: "stats", div };
  }
  if (root === "joueur" && parts[1]) return { kind: "fiche", id: parts[1] };
  if (root === "orga") return hashRoute() && kind !== "orga" ? hashRoute() : { kind: "orga" };
  return hashRoute() || { kind: "player" };
}

// ---------------- Lien public (données compressées dans l'adresse) ----------------
async function encodeDoc(d) {
  const json = JSON.stringify(d);
  const cs = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const buf = new Uint8Array(await new Response(cs).arrayBuffer());
  let bin = ""; buf.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function decodeDoc(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64); const buf = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const ds = new Blob([buf]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return JSON.parse(await new Response(ds).text());
}

// ---------------- Routage ----------------
async function route() {
  stopPoll(); stopOrgaPoll();
  ui.print = null; closeSheet();
  const r = parseRoute();
  const needsSite = ["player", "classement", "calendrier", "reglement", "live", "orga", "r", "plan", "stats", "fiche", "etape4"].includes(r.kind);
  if (needsSite) await fetchSite();
  if (publicLocked() && ["player", "classement", "calendrier", "reglement", "live", "r", "plan", "stats", "fiche", "etape4"].includes(r.kind)) {
    readOnly = true; doc = null; ui.page = "maintenance";
    render(); return;
  }
  if (r.kind === "player") { doc = null; readOnly = true; ui.page = "player"; render(); return; }
  if (r.kind === "classement") { doc = null; readOnly = true; ui.page = "classement"; ui.classement = r.a || "general"; if (r.div) ui.div = r.div; render(); return; }
  if (r.kind === "etape4") { doc = null; readOnly = true; ui.page = "etape4"; if (r.div) ui.div = r.div; render(); return; }
  if (r.kind === "calendrier") { doc = null; readOnly = true; ui.page = "calendrier"; render(); return; }
  if (r.kind === "reglement") { doc = null; readOnly = true; ui.page = "reglement"; render(); return; }
  if (r.kind === "plan") { doc = null; readOnly = true; ui.page = "plan"; render(); return; }
  if (r.kind === "stats" || r.kind === "fiche") {
    doc = null; readOnly = true; ui.page = r.kind; ui.ficheId = r.id || ui.ficheId; if (r.div) ui.div = r.div;
    try {
      const { ok, data } = await api("");
      ui.liveList = ok ? (data.tournaments || []) : (ui.liveList || []);
      const first = (ui.liveList || [])[0];
      if (first && first.id && !ui.statsDoc) {
        const got = await api("/" + encodeURIComponent(first.id));
        if (got.ok && got.data && got.data.doc) ui.statsDoc = normalizeDoc(got.data.doc);
      }
    } catch (e) { /* palmarès officiel suffit */ }
    render(); return;
  }
  if (r.kind === "orga") {
    doc = null; readOnly = false; ui.page = "home";
    if (getCode()) {
      try {
        const { ok, data } = await api("");
        ui.remoteEtapes = ok ? (data.tournaments || []) : [];
      } catch { ui.remoteEtapes = ui.remoteEtapes || []; }
    }
    render(); return;
  }
  if (r.kind === "live") {
    readOnly = true; ui.page = "live"; ui.tab = r.tab || "poules"; ui.liveId = r.id; if (r.div) ui.div = r.div;
    if (!r.id) {
      doc = null;
      try { const { ok, data } = await api(""); ui.liveList = ok ? (data.tournaments || []) : []; }
      catch { ui.liveList = []; ui.cloud = "offline"; }
      render(); return;
    }
    try {
      const { ok, data } = await api("/" + encodeURIComponent(r.id));
      if (!ok || !data.doc) {
        doc = null;
        if (data && data.maintenance && !site.asOrganiser) { ui.page = "maintenance"; render(); return; }
        if (data && (data.hidden === "live" || data.maintenance)) { render(); return; }
        $app.innerHTML = `<header class="top">${MQ_BAR}<div class="top-row wrap"><a href="/live" class="back">‹</a><h1>Étape introuvable</h1></div></header><main class="wrap"><div class="card"><p>Ce lien en direct ne correspond à aucune étape publiée, ou il a été retiré.</p><p><a class="b sec" href="/live">Voir les étapes en direct</a></p></div></main>`;
        return;
      }
      doc = normalizeDoc(data.doc);
      render();
      startPoll(r.id);
    } catch {
      doc = null;
      $app.innerHTML = `<main class="wrap"><div class="card"><h2>Hors ligne</h2><p>Impossible de charger l'étape en direct. Vérifie la connexion et réessaie.</p></div></main>`;
    }
    return;
  }
  if (r.kind === "t" && r.a) {
    const d = store.load(r.a);
    if (!d) { location.href = "/orga"; return; }
    doc = d; readOnly = false; ui.page = "tournoi"; ui.tab = r.b || ui.tab || "inscriptions";
    if (r.div) ui.div = r.div;
    else {
      const c = C.divCounts(d);
      if (c.F && !c.M) ui.div = "F";
      else if (c.M && !c.F) ui.div = "M";
      else ui.div = ui.div === "F" ? "F" : "M";
    }
    if (getCode()) {
      try {
        const { ok, data } = await api("/" + encodeURIComponent(d.id));
        if (ok && data.doc) syncBase = structuredClone(data.doc);
        if (ok && data.doc && (data.doc.meta?.updated || 0) > (d.meta?.updated || 0)) {
          doc = normalizeDoc(data.doc); store.save(doc);
        } else schedulePush();
      } catch { ui.cloud = "offline"; }
      startOrgaPoll(d.id);
    }
  } else if (r.kind === "r" && r.a) {
    try { doc = normalizeDoc(await decodeDoc(r.a)); readOnly = true; ui.page = "public"; ui.tab = ["poules", "tableau", "classement", "documents", "reglement"].includes(r.b) ? r.b : "classement"; if (r.div) ui.div = r.div; }
    catch { doc = null; readOnly = true; $app.innerHTML = `<main class="wrap"><div class="card"><h2>Lien invalide</h2><p>Ce lien de résultats est incomplet. Demande un nouveau lien à l'organisation.</p></div></main>`; return; }
  } else if (r.kind === "joueurs") {
    doc = null; readOnly = false; ui.page = "joueurs";
  } else { doc = null; readOnly = true; ui.page = "player"; }
  render();
}
window.addEventListener("hashchange", route);
window.addEventListener("popstate", route);
window.addEventListener("online", () => { if (!readOnly && doc && getCode()) schedulePush(); });

// ---------------- Rendu ----------------
function chSelector(el) {
  return el && el.dataset && el.dataset.ch ? `[data-ch="${el.dataset.ch}"]` + ["id", "i", "side", "k", "div"].filter((k) => el.dataset[k] != null).map((k) => `[data-${k}="${el.dataset[k]}"]`).join("") : null;
}
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest?.("input[data-ch],select[data-ch],textarea[data-ch]");
  ui._ptr = el ? { el, t: Date.now() } : null;
}, true);
function render() {
  try { annuaire.load(); } catch {}
  ui._estMap = doc ? Estime.estimateMap(doc) : {};

  const keep = [...document.querySelectorAll("[data-keep-scroll]")].map((el) => [el.dataset.keepScroll, el.scrollLeft, el.scrollTop]);
  const keepOpen = [...document.querySelectorAll("details[data-keep-open]")].map((el) => [el.dataset.keepOpen, el.open]);
  let ae = document.activeElement, selRange = ae && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
  // Au pouce : on vient de toucher une autre case pendant que la précédente s'enregistre → c'est elle qui garde le focus
  if (ui._ptr && Date.now() - ui._ptr.t < 800 && ui._ptr.el !== ae && ui._ptr.el.isConnected) { ae = ui._ptr.el; selRange = null; }
  const fsel = chSelector(ae);
  document.body.dataset.mode = readOnly ? "public" : "org";
  if (ui.print) $app.innerHTML = renderPrint();
  else if (ui.page === "maintenance") $app.innerHTML = renderMaintenance();
  else if (ui.page === "player") $app.innerHTML = renderPlayerHome();
  else if (ui.page === "classement") $app.innerHTML = renderClassement();
  else if (ui.page === "etape4") $app.innerHTML = renderEtape4();
  else if (ui.page === "calendrier") $app.innerHTML = renderCalendrier();
  else if (ui.page === "reglement") $app.innerHTML = renderPublicReglement();
  else if (ui.page === "plan") $app.innerHTML = renderPlanPage();
  else if (ui.page === "stats") $app.innerHTML = renderStatsPage();
  else if (ui.page === "fiche") $app.innerHTML = renderFichePage();
  else if (ui.page === "joueurs") $app.innerHTML = renderJoueurs();
  else if (ui.page === "live" && !doc) $app.innerHTML = renderLiveList();
  else if (!doc) $app.innerHTML = renderHome();
  else $app.innerHTML = renderTournament();
  if (ui.confirm) $app.insertAdjacentHTML("beforeend", confirmBox());
  if (fsel) { const f = document.querySelector(fsel); if (f) { f.focus({ preventScroll: true }); if (selRange && f.setSelectionRange) { try { f.setSelectionRange(selRange[0], selRange[1]); } catch (e) {} } } }
  keep.forEach(([k, l, t]) => { const el = document.querySelector(`[data-keep-scroll="${k}"]`); if (el) { el.scrollLeft = l; el.scrollTop = t; } });
  keepOpen.forEach(([k, o]) => { const el = document.querySelector(`details[data-keep-open="${k}"]`); if (el) el.open = o; });
  if (ui.scrollTo) { const el = document.getElementById(ui.scrollTo); if (el) { ui.scrollTo = null; setTimeout(() => el.scrollIntoView({ block: "center" }), 60); } }
  afterRender();
}
function afterRender() {
  const top = document.querySelector("header.top");
  if (top) {
    const anchor = top.querySelector(".div-switch, .player-nav");
    top.style.setProperty("--hide", anchor ? Math.max(0, anchor.offsetTop - 6) + "px" : "0px");
  }
  const tabs = document.querySelector("nav.tabs");
  if (tabs) {
    const on = tabs.querySelector(".on");
    if (on && !tabs.dataset.centered) { tabs.scrollLeft = Math.max(0, on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2); }
    const fade = () => { tabs.classList.toggle("more-r", tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 4); tabs.classList.toggle("more-l", tabs.scrollLeft > 4); };
    fade(); tabs.addEventListener("scroll", fade, { passive: true });
  }
}
window.addEventListener("resize", () => afterRender());
function updateSaveBadge() {
  const el = document.querySelector(".savebadge");
  if (el) el.innerHTML = saveBadge();
}
function saveBadge() {
  if (readOnly && ui.page === "live") return `<span class="sync live">En direct</span>`;
  if (readOnly) return `<span class="sync readonly">Lecture seule</span>`;
  if (ui.cloud === "ok") return `<span class="sync ok">Enregistré<span class="lg"> · en ligne</span></span>`;
  if (ui.cloud === "pending") return `<span class="sync pending">Publication…</span>`;
  if (ui.cloud === "offline") return `<span class="sync off">Hors ligne<span class="lg"> · copie locale</span></span>`;
  if (ui.cloud === "auth") return `<span class="sync err">Code refusé</span>`;
  if (ui.cloud === "err") return `<span class="sync err">Non publié<span class="lg"> · copie locale</span></span>`;
  return `<span class="sync ok">Enregistré<span class="lg"> sur cet appareil</span></span>`;
}
const catClass = (c) => (c === "Masculin" ? "H" : c === "Mixte" ? "M" : "F");
const fmtDate = (s) => { if (!s) return ""; const d = new Date(s + "T12:00:00"); return isNaN(d) ? s : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); };
function tourneyBadges(t) {
  if (t.teamsF != null || t.teamsM != null) {
    return `<span class="badge F">F ${t.teamsF || 0}</span> <span class="badge H">M ${t.teamsM || 0}</span>`;
  }
  if (t.category && t.category !== "Masculin / Féminin") return `<span class="badge ${catClass(t.category)}">${esc(t.category)}</span>`;
  return `<span class="badge H">H / F</span>`;
}
function tourneyTeamsLabel(t) {
  if (t.teamsF != null || t.teamsM != null) return `${t.teamsF || 0} F · ${t.teamsM || 0} M`;
  return `${t.teams || 0} équipes`;
}
function divSwitcher() {
  const c = C.divCounts(doc);
  return `<div class="div-switch" role="tablist" aria-label="Tableau féminin ou masculin">
    <button type="button" data-act="div" data-v="F" class="${ui.div === "F" ? "on" : ""}" aria-selected="${ui.div === "F"}">Féminin <span class="n">${c.F}</span></button>
    <button type="button" data-act="div" data-v="M" class="${ui.div === "M" ? "on" : ""}" aria-selected="${ui.div === "M"}">Masculin <span class="n">${c.M}</span></button>
  </div>
  <p class="div-sum muted small">${divSummary()}</p>`;
}
function divSummary() {
  const c = C.divCounts(doc);
  return ["F", "M"].map((k) => {
    const x = cur(doc, k);
    const n = c[k];
    const np = C.poolsOf(x).length;
    return `${C.divLabel(k)} : ${n} équipe${n > 1 ? "s" : ""}${np ? `, ${np} poule${np > 1 ? "s" : ""}` : ""}, ${Louis.usesLouis(x) ? `feuille de Louis ${Louis.louisCapacity(x)} places` : `tableau à ${C.sizeOf(x)}`}`;
  }).join(" · ");
}


function playerNav(active) {
  const items = [["/", "Accueil", "player"], ["/classement", "Classements", "classement"], ["/stats", "Stats", "stats"], ["/live", "Étapes", "live"], ["/plan", "Plan", "plan"], ["/calendrier", "Calendrier", "calendrier"], ["/reglement", "Règlement", "reglement"]];
  return `<nav class="player-nav" aria-label="Espace joueurs et joueuses">${items.map(([href, label, k]) => `<a href="${href}" class="${active === k ? "on" : ""}">${label}</a>`).join("")}</nav>`;
}
function playerChrome(title, active, sub = "") {
  const banner = site.asOrganiser && site.maintenance ? `<div class="banner preview-banner">Aperçu organisateur : le site est en maintenance pour le public.</div>` : "";
  const off = site.asOrganiser && site.open && active && !sectionOn(active === "classement" ? (ui.classement === "general" || !ui.classement ? "general" : "etape" + ui.classement) : active === "reglement" ? "reglement" : active === "calendrier" ? "calendrier" : active === "live" ? "live" : active === "plan" ? "plan" : "") && active !== "player"
    ? `<div class="banner">Cette rubrique est masquée pour le public (réglage organisateur).</div>` : "";
  return `<header class="top">${MQ_BAR}<div class="wrap"><div class="top-row">${brandMark("/")}<h1>${title}</h1></div>${sub ? `<p class="sub">${sub}</p>` : ""}${playerNav(active)}</div></header>${banner}${off}`;
}
function hiddenSection(label) {
  return `<main class="wrap"><div class="card"><h2>${esc(label)}</h2><p>Cette rubrique n'est pas disponible pour le moment. Revenez un peu plus tard.</p><p><a class="b sec" href="/">Retour à l'accueil</a></p></div></main>`;
}
function renderMaintenance() {
  return `
  <header class="top">${MQ_BAR}<div class="wrap"><div class="top-row">${brandMark(false)}<h1>LMBV · Beach-volley Martinique</h1></div></div></header>
  <main class="wrap">
    <div class="card maintenance-card">
      <p class="live-kicker">Championnat de Martinique · saison 2026-2027</p>
      <h2>Site en maintenance, revenez bientôt</h2>
      <p>L'espace joueurs et joueuses est temporairement fermé, le temps d'une mise à jour. Merci de votre patience.</p>
    </div>
    <div class="card">
      <h3>Espace organisateur</h3>
      ${getCode() ? `<p class="ok-msg">Code mémorisé. <a href="/orga">Ouvrir l'espace organisateur</a></p>` : `<p class="muted small">Code organisateur pour prévisualiser le site.</p>
        <form data-form="orgcode" class="row mt"><input class="grow" name="code" type="password" autocomplete="off" spellcheck="false" placeholder="Code organisateur" required><button class="b">Entrer</button></form>
        ${ui.cloud === "auth" ? `<p class="err">Ce code a été refusé.</p>` : ""}`}
    </div>
  </main>`;
}
function todayMQ() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Martinique" });
}
function etapeNumber(title, date) {
  const m = String(title || "").match(/[ée]tape\s*(\d+)/i);
  if (m) return Number(m[1]);
  return ({ "2026-09-26": 1, "2026-10-18": 2, "2026-11-22": 3, "2026-12-13": 4 })[date] || 0;
}
const DEFAULT_CAL = [
  { date: "2026-09-26", dateLabel: "26 septembre 2026", title: "Étape 1", place: "Plage du Coin, Le Carbet" },
  { date: "2026-10-18", dateLabel: "18 octobre 2026", title: "Étape 2", place: "Plage du Coin, Le Carbet" },
  { date: "2026-11-22", dateLabel: "22 novembre 2026", title: "Étape 3", place: "Plage du Coin, Le Carbet" },
  { date: "2026-12-13", dateLabel: "dimanche 13 décembre 2026", title: "Étape 4", place: "Plage du Coin, Le Carbet" },
];
function matchPublishedEtape(e, live) {
  const num = etapeNumber(e.title, e.date);
  return (live || []).find((t) =>
    (t.date && t.date === e.date) ||
    (num && (t.id === "etape-" + num || etapeNumber(t.name, t.date) === num))
  );
}
function seasonEtapes() {
  const today = todayMQ();
  const cal = (site.content && site.content.calendar) || [];
  const src = cal.length ? cal : DEFAULT_CAL;
  const live = ui.liveList || [];
  const used = new Set();
  const rows = src.map((e, i) => {
    const num = etapeNumber(e.title, e.date) || (i + 1);
    const pub = matchPublishedEtape(e, live);
    if (pub && pub.id) used.add(pub.id);
    const place = e.place || "Plage du Coin, Le Carbet";
    let state, href = "";
    if (pub) {
      href = "/live/" + pub.id;
      state = e.date > today ? "upcoming" : (e.date === today ? "live" : "done");
    } else {
      href = num <= 3 ? "/classement/" + num : (num === 4 ? "/etape-4" : "");
      state = e.date >= today ? "upcoming" : "done";
    }
    return {
      num, title: e.title || ("Étape " + num),
      date: e.date,
      dateLabel: e.dateLabel || fmtDate(e.date),
      place, state, href, id: pub && pub.id,
      ics: "/agenda/etape-" + num + ".ics",
    };
  });
  live.forEach((t) => {
    if (!t || !t.id || used.has(t.id)) return;
    const date = t.date || "";
    const state = !date ? "live" : (date > today ? "upcoming" : (date === today ? "live" : "done"));
    rows.push({
      num: etapeNumber(t.name, t.date) || 0,
      title: t.name || "Étape",
      date, dateLabel: fmtDate(t.date),
      place: t.place || "Plage du Coin, Le Carbet",
      state, href: "/live/" + t.id, id: t.id, ics: "",
    });
  });
  rows.sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.num - b.num));
  return rows;
}
function featuredEtape() {
  const all = seasonEtapes();
  return all.find((e) => e.state === "live")
    || all.find((e) => e.state === "upcoming")
    || all.filter((e) => e.state === "done").pop()
    || all[all.length - 1];
}
function etapeStateLabel(s) {
  return s === "live" ? "En direct" : s === "done" ? "Terminée" : "À venir";
}
function icsButton(href, label) {
  if (!href) return "";
  return `<a class="b sm sec ics-btn" href="${esc(href)}" download>${label || "Ajouter à l'agenda"}</a>`;
}
function etapeActionLabel(e) {
  return e.state === "live" ? "Voir le direct" : e.state === "done" ? "Voir les résultats" : "Voir l'étape";
}
function renderEtapeCard(e, featured) {
  if (!e) return "";
  const cls = `card etape-card${featured ? " featured" : ""}${e.state === "live" ? " is-live" : ""}${e.state === "done" ? " is-done" : ""}`;
  const go = e.href ? `<a class="b sm${e.state === "live" ? "" : " sec"}" href="${esc(e.href)}">${etapeActionLabel(e)}</a>` : "";
  return `<div class="${cls}">
    <p class="kicker">${etapeStateLabel(e.state)}</p>
    <h2>${esc(e.title)}</h2>
    <p>${esc(e.dateLabel)}</p>
    <p class="muted">${esc(e.place)}</p>
    <div class="etape-actions">${go}${icsButton(e.ics)}</div>
  </div>`;
}

function renderPlayerHome() {
  const season = (site.content && site.content.season) || { title: "Championnat de Martinique de Beach-Volley", season: "2026-2027" };
  const feat = featuredEtape();
  const tile = (href, kicker, title, text, section, cls = "") => {
    const on = sectionOn(section);
    return `<a class="home-tile ${cls} ${on ? "" : "is-off"}" href="${href}"><span class="kicker">${kicker}</span><strong>${title}</strong><span class="muted small">${on ? text : "Rubrique masquée pour le moment."}</span></a>`;
  };
  return `
  ${playerChrome("Beach-volley Martinique", "player", season.title + " · saison " + season.season)}
  <main class="wrap player-home">
    <div class="colibri-watermark" aria-hidden="true">${COLIBRI_SVG}</div>
    ${renderEtapeCard(feat, true)}
    <div class="tile-grid">
      ${tile("/classement", "Officiel", "Classements officiels", "Général et étapes, féminin et masculin.", "general")}
      ${tile("/plan", "Lieu", "Plan de la plage", "Terrains de la Plage du Coin.", "plan")}
      ${tile("/stats", "Saison", "Stats & joueurs", "Palmarès officiel et fiches.", "stats")}
    </div>
    <p class="org-link muted small"><a href="/orga">Espace organisateur</a></p>
  </main>`;
}
function classementKey() {
  const a = ui.classement || "general";
  if (a === "1" || a === "etape1") return "etape1";
  if (a === "2" || a === "etape2") return "etape2";
  if (a === "3" || a === "etape3") return "etape3";
  return "general";
}
function renderClassement() {
  const key = classementKey();
  const titles = { general: "Classement général", etape1: "Étape 1", etape2: "Étape 2", etape3: "Étape 3" };
  if (!sectionOn(key) && !site.asOrganiser) return playerChrome(titles[key], "classement") + hiddenSection(titles[key]);
  const div = ui.div === "F" ? "F" : "M";
  const all = ((site.content && site.content.classements) || []);
  const etape = key === "general" ? null : Number(key.replace("etape", ""));
  const list = all.filter((c) => (key === "general" ? c.kind === "general" : c.kind === "etape" && c.etape === etape));
  const sub = "Championnat de Martinique de Beach-Volley · saison 2026-2027";
  const tabs = [["general", "Général", "/classement"], ["etape1", "Étape 1", "/classement/1"], ["etape2", "Étape 2", "/classement/2"], ["etape3", "Étape 3", "/classement/3"]];
  const sw = `<div class="div-switch" role="tablist" aria-label="Tableau féminin ou masculin">
      <button type="button" data-act="cdiv" data-v="F" class="${div === "F" ? "on" : ""}">Féminin</button>
      <button type="button" data-act="cdiv" data-v="M" class="${div === "M" ? "on" : ""}">Masculin</button>
    </div>`;
  const nav = `<div class="class-tabs">${tabs.map(([k, lab, href]) => `<a href="${href}" class="${key === k ? "on" : ""} ${sectionOn(k) ? "" : "is-off"}">${lab}</a>`).join("")}</div>`;
  const forDiv = list.filter((c) => c.div === div && !c.archived);
  const edNav = "";
  const doc = key === "general" ? (forDiv.find((c) => c.current) || forDiv[0]) : forDiv[0];
  let body;
  if (!doc) {
    const other = list.length ? `Le document disponible ici concerne le tableau ${list[0].div === "F" ? "féminin" : "masculin"}.` : "";
    body = `<div class="card"><p>Le classement officiel « ${esc(titles[key])} » (${div === "F" ? "féminin" : "masculin"}) n'est pas encore intégré. Aucun résultat n'a été inventé.</p>${other ? `<p class="muted small">${other}</p>` : ""}</div>`;
  } else {
    const cols = doc.columns || ["RANG", "JOUEUR 1", "JOUEUR 2", "POINTS"];
    const rows = (doc.rows || []).map((r) => {
      const pod = /^(1er|1re)$/.test(r.rank) ? "pod1" : r.rank === "2e" ? "pod2" : r.rank === "3e" ? "pod3" : "";
      const values = r.cells || (r.points != null ? [r.points] : []);
      const tds = [`<td>${esc(r.rank)}</td>`, `<td>${esc(r.p1)}</td>`, `<td>${esc(r.p2)}</td>`, ...values.map((v) => `<td class="n">${esc(v)}</td>`)].join("");
      return `<tr class="${pod}">${tds}</tr>`;
    }).join("");
    const notes = [...(doc.notes || []), ...(doc.note ? [doc.note] : [])];
    body = `<div class="card">
      <h2>${esc(doc.title)}</h2>
      <p class="muted">${esc(doc.subtitle)}${doc.dateLabel ? " · " + esc(doc.dateLabel) : ""}${doc.place ? " · " + esc(doc.place) : ""}</p>
      ${doc.intro ? `<p class="muted small">${esc(doc.intro)}</p>` : ""}
      <div class="tscroll"><table class="big class-table">
        <thead><tr>${cols.map((h, i) => `<th${i >= 3 ? " class=n" : ""}>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      ${notes.map((n) => `<p class="muted small mt">${esc(n)}</p>`).join("")}
      ${doc.footer ? `<p class="muted small">${esc(doc.footer)}</p>` : ""}
      ${doc.file ? `<p class="mt"><a class="b sec" href="/api/public/doc/${esc(doc.id)}" target="_blank" rel="noopener">Voir le document d'origine (PDF)</a></p>` : ""}
    </div>`;
  }
  return `${playerChrome(titles[key], "classement", sub)}
  <main class="wrap">${nav}${sw}${edNav}${body}</main>`;
}
function renderEtape4() {
  if (!sectionOn("etape4") && !site.asOrganiser) return playerChrome("Étape 4", "calendrier") + hiddenSection("Étape 4");
  const div = ui.div === "F" ? "F" : "M";
  const sw = `<div class="div-switch" role="tablist" aria-label="Tableau féminin ou masculin">
      <button type="button" data-act="cdiv" data-v="F" class="${div === "F" ? "on" : ""}">Féminin</button>
      <button type="button" data-act="cdiv" data-v="M" class="${div === "M" ? "on" : ""}">Masculin</button>
    </div>`;
  return `${playerChrome("Étape 4", "calendrier", "Championnat de Martinique de Beach-Volley · saison 2026-2027")}
  <main class="wrap">${sw}${Etape4.renderEtape4Main(esc, div)}</main>`;
}
function renderCalendrier() {
  if (!sectionOn("calendrier") && !site.asOrganiser) return playerChrome("Calendrier", "calendrier") + hiddenSection("Calendrier");
  const rows = seasonEtapes();
  const body = rows.length
    ? `<div class="card">
      <div class="cal-season">${icsButton("/agenda/saison-2026-2027.ics", "Toute la saison, ajouter à l'agenda")}</div>
      <ul class="cal-list">${rows.map((e) => `<li class="cal-item">
        <div><b>${esc(e.title)}</b> <span class="badge-state ${e.state}">${etapeStateLabel(e.state)}</span>
        <br>${esc(e.dateLabel)}
        <br><span class="muted small">${esc(e.place)}</span></div>
        <div class="etape-actions">${e.href ? `<a class="b sm sec" href="${esc(e.href)}">${etapeActionLabel(e)}</a>` : ""}${icsButton(e.ics)}</div>
      </li>`).join("")}</ul>
    </div>`
    : `<div class="card"><p>Aucune date de saison n'est disponible pour le moment.</p></div>`;
  return `${playerChrome("Calendrier", "calendrier", "Championnat de Martinique de Beach-Volley · saison 2026-2027")}
  <main class="wrap">${body}</main>`;
}
function renderPublicReglement() {
  if (!sectionOn("reglement") && !site.asOrganiser) return playerChrome("Règlement & charte", "reglement") + hiddenSection("Règlement & charte");
  return `${playerChrome("Règlement & charte", "reglement", "Championnat de Martinique de Beach-Volley · saison 2026-2027")}
  <main class="wrap">${tabReglement()}</main>`;
}

function renderAccessCard() {
  const on = site.open;
  const secs = Object.keys(SECTION_LABELS).map((k) => {
    const checked = site.sections[k] !== false;
    return `<label class="sec-tog"><input type="checkbox" data-act="access-sec" data-v="${k}" ${checked ? "checked" : ""} ${on ? "" : "disabled"}> ${SECTION_LABELS[k]}</label>`;
  }).join("");
  return `<div class="card access-card">
    <h2>Accès au site public</h2>
    <p class="muted small">En désactivant l'accès, le public voit uniquement la page de maintenance. Avec le code, tu gardes l'aperçu.</p>
    <div class="access-toggle">
      <button type="button" class="b ${on ? "" : "sec"}" data-act="access-open" ${on ? "disabled" : ""}>Activé</button>
      <button type="button" class="b ${on ? "sec danger" : "danger"}" data-act="access-close" ${on ? "" : "disabled"}>Désactivé · maintenance</button>
    </div>
    <p class="muted small mt">${on ? "Le site est ouvert au public." : "Le public voit uniquement la page de maintenance."}</p>
    <h3>Rubriques visibles (quand le site est ouvert)</h3>
    <div class="sec-togs">${secs}</div>
    <p class="muted small">Décoche une rubrique pour la masquer, sans fermer tout le site.</p>
  </div>`;
}
function renderHome() {
  const list = store.index().sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const db = annuaire.load();
  const nPlay = Object.keys(db.players || {}).length;
  return `
  <header class="top">${MQ_BAR}<div class="top-row wrap">${brandMark("/")}<h1>LMVB · Espace organisateur</h1></div></header>
  <main class="wrap">
    <p class="muted small" style="margin-top:0"><a href="/">← Espace joueurs et joueuses</a></p>
    ${renderAccessCard()}
    ${site.asOrganiser ? renderGeneralCheck() : ""}
    <div class="home-grid">
      <div class="card"><h2>Mes étapes</h2>
        ${list.length ? `<div class="tlist">${list.map((t) => `<a href="#/t/${esc(t.id)}/inscriptions"><span><b>${esc(t.name || "Sans nom")}</b> ${tourneyBadges(t)}<br><span class="muted">${esc(fmtDate(t.date))} · ${tourneyTeamsLabel(t)}</span></span><span class="chev">›</span></a>`).join("")}</div>`
          : `<p class="muted">Aucune étape pour l'instant. Crée-en une ci-contre.</p>`}
        ${(() => {
          const localIds = new Set(list.map((x) => x.id));
          const remote = (ui.remoteEtapes || []).filter((t) => t && t.id && !localIds.has(t.id));
          if (!remote.length) return "";
          return `<h3 class="mt">Sur le serveur</h3><p class="muted small">Étapes en ligne, pas encore sur cet appareil (y compris les brouillons, invisibles du public).</p><div class="tlist">${remote.map((t) => `<a href="#" data-act="remote-open" data-id="${esc(t.id)}"><span><b>${esc(t.name || "Sans nom")}</b> ${t.status === "brouillon" || t.livePublic === false ? `<span class="badge">Brouillon</span>` : ""} ${tourneyBadges(t)}<br><span class="muted">${esc(fmtDate(t.date))} · ${tourneyTeamsLabel(t)}${t.place ? " · " + esc(t.place) : ""}</span></span><span class="chev">›</span></a>`).join("")}</div>`;
        })()}
        <p class="muted small">Tableaux féminin et masculin ensemble. Sauvegarde auto sur cet appareil, et en ligne si le code est enregistré.</p>
        <div class="row mt">${armBtn("wipeall", "Nouvelle étape / Tout effacer", "Tout effacer sur cet appareil ?")}</div>
        <p class="muted small">Efface les étapes et scores de cet appareil. L'annuaire officiel du 22 novembre sera rechargé (tes modifications d'annuaire aussi).</p>
      </div>
      <div class="card"><h2>Nouvelle étape</h2>
        <form data-form="create">
          <label class="f">Nom de l'étape</label><input name="name" required placeholder="Nom de l'étape" value="">
          <div class="two"><div><label class="f">Date</label><input name="date" type="date" value=""></div>
          <div><label class="f">Lieu</label><input name="place" placeholder="Lieu" value=""></div></div>
          <label class="f">Format par défaut (modifiable ensuite pour chaque tableau)</label><select name="sets"><option value="1" selected>1 set de 21 points</option><option value="3">2 sets gagnants de 21 (3e set en 15)</option></select>
          <div class="row mt"><button class="b" type="submit">Créer l'étape</button></div>
        </form>
        <hr><h3>Annuaire</h3>
        <p class="muted small">${nPlay} joueuses et joueurs (liste du 22 novembre 2026). Les paires se composent dans chaque étape.</p>
        <a class="b sec" href="#/joueurs">Voir et modifier l'annuaire</a>
        <hr><h3>Reprendre une sauvegarde</h3>
        <p class="muted small">Pour changer d'appareil : exporte le fichier depuis Documents, puis importe-le ici.</p>
        <input type="file" accept="application/json,.json" data-ch="import">
      </div>
      <div class="card"><h2>Code organisateur</h2>
        ${getCode() ? `<p class="ok-msg">Code mémorisé sur cet appareil. Les scores saisis ici sont publiés en direct.</p>
          <div class="row mt"><button class="b sm sec" data-act="code-forget">Oublier le code de cet appareil</button></div>`
          : `<p class="muted small">Entre une fois le code organisateur (le même pour Meyann et Louis). Il reste sur cet appareil.</p>
          <form data-form="orgcode" class="row mt"><input class="grow" name="code" type="password" autocomplete="off" spellcheck="false" placeholder="Code organisateur" required><button class="b">Enregistrer</button></form>
          ${ui.cloud === "auth" ? `<p class="err">Ce code a été refusé. Vérifie-le et réessaie.</p>` : ""}`}
        <p class="muted small mt">Le public ouvre <a href="/live">le tableau en direct</a>, sans code.</p>
        <a class="b sec mt" href="/live">Voir le tableau en direct</a>
      </div>
    </div>
  </main>`;
}
function renderLiveList() {
  if (!sectionOn("live") && !site.asOrganiser) return playerChrome("Étapes", "live") + hiddenSection("Étapes");
  const rows = seasonEtapes();
  return `
  ${playerChrome("Étapes", "live", "Championnat de Martinique · saison 2026-2027")}
  <main class="wrap etape-list">
    ${rows.map((e) => renderEtapeCard(e)).join("") || `<div class="card"><p class="muted">Aucune étape n'est indiquée pour le moment.</p></div>`}
  </main>`;
}

function renderJoueurs() {
  const db = annuaire.load();
  const q = ui.annuaireQ || "";
  const list = (cat) => Object.values(db.players).filter((p) => p.category === cat)
    .sort((a, b) => (a.nom || "ÿ").localeCompare(b.nom || "ÿ", "fr") || (a.prenom || "").localeCompare(b.prenom || "", "fr"));
  const rowP = (p) => `<li data-annuaire-item data-search="${esc(playerSearch(p))}" ${q && !textMatches(q, playerSearch(p)) ? "hidden" : ""}>${p.flag ? `<span class="flag" title="${esc(p.flag)}">!</span>` : ""}<span class="grow"><b>${esc(personName(p))}</b>${p.flag ? `<br><span class="warn small">${esc(p.flag)}</span>` : ""}</span>
    ${ui.armed === "delplayer:" + p.id ? `<button class="icon armed" data-act="player-del" data-id="${p.id}">Suppr.?</button>` : `<button class="icon" data-act="arm" data-v="delplayer:${p.id}" aria-label="Supprimer">✕</button>`}</li>`;
  const block = (cat, title) => `<div class="card"><h2>${title} (${list(cat).length})</h2>
    <ul class="list">${list(cat).map(rowP).join("") || `<li class="muted">Personne pour l'instant.</li>`}</ul>
    <form data-form="addplayer" data-cat="${cat}" class="row mt"><input name="prenom" placeholder="Prénom"><input name="nom" placeholder="Nom" required><button class="b sm">Ajouter</button></form>
  </div>`;
  return `
  <header class="top">${MQ_BAR}<div class="wrap"><div class="top-row"><a class="back" href="/orga" title="Espace organisateur">‹</a>${brandMark("/orga")}<h1>Annuaire LMVB</h1></div></div></header>
  <main class="wrap">
    <p class="banner">Liste officielle du 22 novembre 2026. Chargée seulement si l'annuaire de cet appareil est vide, tes modifications ne sont pas écrasées. Les paires se composent dans chaque étape, pas ici.</p>
    <div class="card"><label class="f" for="annuaire-q">Rechercher un nom ou un prénom</label>
      <input type="search" id="annuaire-q" placeholder="Ex. vero, hardy, garcy" value="${esc(q)}" autocomplete="off" spellcheck="false"></div>
    <div class="cols">${block("F", "Féminin")}${block("M", "Masculin")}</div>
  </main>`;
}


// ---------- Onglet Inscriptions / Composer les paires ----------
function inscriptionLabel(db, p) {
  if (p.name) return p.name;
  const a = p.nameA || personName(db.players[p.a]);
  const b = p.nameB || personName(db.players[p.b]);
  return `${a} / ${b}`;
}
function lastTournamentWithPairs(exceptId, div) {
  const list = store.index().filter((t) => t.id !== exceptId).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  for (const t of list) {
    const d = store.load(t.id);
    if (!d) continue;
    const x = C.bindDoc(d, div || "M");
    if (C.pairsOf(x).length) return { raw: d, view: x };
  }
  return null;
}
function addInscription(d, a, b, name) {
  if (!a || !b || a === b) return "Choisis deux personnes différentes";
  const used = new Set();
  C.pairsOf(d).forEach((p) => { used.add(p.a); used.add(p.b); });
  if (used.has(a) || used.has(b)) return "Cette personne est déjà dans une autre paire de cette étape";
  const db = annuaire.load();
  const id = C.uid("b"), teamId = C.uid("t");
  const nameA = personName(db.players[a]), nameB = personName(db.players[b]);
  const label = (name || "").trim() || `${nameA} / ${nameB}`;
  d.pairs = d.pairs || {};
  d.pairs[id] = { id, a, b, name: (name || "").trim(), nameA, nameB, teamId, order: nextOrder(d.pairs) };
  d.teams[teamId] = { name: label, order: nextOrder(d.teams), pairId: id, playerA: a, playerB: b };
  return null;
}
function updateInscription(d, id, a, b, name) {
  const p = (d.pairs || {})[id];
  if (!p) return "Paire introuvable";
  if (!a || !b || a === b) return "Choisis deux personnes différentes";
  const used = new Set();
  C.pairsOf(d).forEach((x) => { if (x.id !== id) { used.add(x.a); used.add(x.b); } });
  if (used.has(a) || used.has(b)) return "Cette personne est déjà dans une autre paire de cette étape";
  const db = annuaire.load();
  p.a = a; p.b = b;
  p.name = (name || "").trim();
  p.nameA = personName(db.players[a]);
  p.nameB = personName(db.players[b]);
  const label = p.name || `${p.nameA} / ${p.nameB}`;
  if (p.teamId && d.teams[p.teamId]) {
    d.teams[p.teamId].name = label;
    d.teams[p.teamId].playerA = a;
    d.teams[p.teamId].playerB = b;
  }
  return null;
}
function deleteInscription(d, id) {
  const p = (d.pairs || {})[id];
  if (!p) return;
  const tid = p.teamId;
  delete d.pairs[id];
  if (tid && d.teams[tid]) {
    for (const [mid, m] of Object.entries(d.matches)) if (m.a === tid || m.b === tid) delete d.matches[mid];
    d.bracket.seeds = (d.bracket.seeds || []).map((s) => (s === tid ? null : s));
    delete d.teams[tid];
  }
}
function tabInscriptions() {
  const db = annuaire.load();
  const pairs = C.pairsOf(cur());
  const n = pairs.length;
  const code = ui.div === "M" ? "M" : "F";
  const players = Object.values(db.players).filter((p) => p.category === code)
    .sort((a, b) => (a.nom || "ÿ").localeCompare(b.nom || "ÿ", "fr") || (a.prenom || "").localeCompare(b.prenom || "", "fr"));
  const used = new Set();
  pairs.forEach((p) => { used.add(p.a); used.add(p.b); });
  const editing = ui.editPair && cur().pairs[ui.editPair] ? cur().pairs[ui.editPair] : null;
  if (editing) { used.delete(editing.a); used.delete(editing.b); }
  const unpaired = players.filter((p) => !used.has(p.id) && !(editing && (p.id === editing.a || p.id === editing.b))).length;
  // recount unpaired among all category players not in a pair (including those reserved by the form)
  const trulyUnpaired = players.filter((p) => !C.pairsOf(cur()).some((x) => x.a === p.id || x.b === p.id)).length;
  const opts = (except) => players.map((p) => ({
    value: p.id, label: personName(p), search: playerSearch(p),
    disabled: used.has(p.id) && p.id !== except,
  }));
  const prev = lastTournamentWithPairs(doc.id, ui.div);
  const row = (p, i) => {
    const lab = inscriptionLabel(db, p);
    const editingThis = ui.editPair === p.id;
    return `<li class="${editingThis ? "pair-edit" : ""}"><span class="num-badge">${i + 1}</span>
      <span class="grow"><b>${esc(lab)}</b>${orgaE4() ? "" : `<br><span class="muted small">${esc(p.nameA || personName(db.players[p.a]))} · ${esc(p.nameB || personName(db.players[p.b]))}</span>`}</span>
      ${readOnly ? "" : `${editingThis ? `<button class="icon" data-act="pair-cancel">Annuler</button>` : `<button class="icon" data-act="pair-edit" data-id="${p.id}" aria-label="Modifier">✎</button>`}
      ${ui.armed === "delinspair:" + p.id ? `<button class="icon armed" data-act="inspair-del" data-id="${p.id}">Suppr.?</button>` : `<button class="icon" data-act="arm" data-v="delinspair:${p.id}" aria-label="Supprimer">✕</button>`}`}</li>`;
  };
  const formTitle = editing ? "Modifier la paire" : "Composer une paire";
  return `
  <div class="cols">
  <div class="card"><h2>Inscriptions / Composer les paires · ${esc(C.divLabel(ui.div))}</h2>
    <p class="insc-count"><b>${n}</b> paire${n > 1 ? "s" : ""} inscrite${n > 1 ? "s" : ""}</p>
    <p class="muted small">${players.length ? `${trulyUnpaired} joueur·euse${trulyUnpaired > 1 ? "s" : ""} encore sans paire dans cette catégorie.` : "Ajoute des personnes dans l'annuaire pour les inscrire."}
      ${n ? ` Ce nombre sert automatiquement de « Nombre d'équipes » pour le tableau (${C.autoSizeFor(n) } places, ajustable dans l'onglet Tableau).` : ""}</p>
    <ol class="list teams">${pairs.map(row).join("") || `<li class="muted">Aucune paire pour l'instant. Choisis deux personnes ci-dessous.</li>`}</ol>
    ${readOnly ? "" : `<form data-form="addinsc" class="mt">
      <h3>${formTitle}</h3>
      <div class="row combo-row">
        ${comboHTML({ name: "a", placeholder: "Joueur·euse 1", value: editing ? editing.a : "", options: opts(editing ? editing.a : "") })}
        ${comboHTML({ name: "b", placeholder: "Joueur·euse 2", value: editing ? editing.b : "", options: opts(editing ? editing.b : "") })}
      </div>
      <div class="row mt"><input class="grow" name="name" placeholder="Nom de l'équipe (optionnel)" value="${esc(editing ? (editing.name || "") : "")}">
        ${editing ? `<input type="hidden" name="id" value="${esc(editing.id)}"><button class="b">Enregistrer la modification</button>` : `<button class="b">Inscrire la paire</button>`}
      </div>
    </form>
    ${prev ? `<div class="row mt">${armBtn("reuse-pairs", "Reprendre les paires de la dernière étape", n ? "Remplacer les paires actuelles ?" : "Reprendre ces paires ?")}</div>
      <p class="muted small">Part de ${esc(prev.raw.meta.name || "Sans nom")} (${esc(C.divLabel(ui.div))}, ${C.pairsOf(prev.view).length} paires). Rien n'est copié tant que tu ne cliques pas.</p>` : `<p class="muted small">Tu pourras reprendre les paires d'une étape précédente une fois qu'une autre étape aura des inscriptions.</p>`}
    <p class="muted small mt">Une même personne ne peut pas être dans deux paires de cette étape.</p>`}
  </div>
  </div>`;
}

const TABS = [["inscriptions", "Inscriptions"], ["equipes", "Équipes"], ["poules", "Poules"], ["tableau", "Tableau"], ["conducteur", "Conducteur"], ["classement", "Classement"], ["modalites", "Modalités"], ["reglement", "Règlement"], ["documents", "Documents"]];
function renderTournament() {
  const tabs = readOnly ? TABS.filter(([k]) => !["equipes", "inscriptions", "modalites", "conducteur"].includes(k)) : TABS;
  if (!tabs.find(([k]) => k === ui.tab)) ui.tab = tabs[0][0];
  const m = doc.meta;
  const back = ui.page === "live" ? `<a class="back" href="/live" title="Étapes en direct">‹</a>` : (readOnly ? brandMark("/") : `<a class="back" href="/orga" title="Espace organisateur">‹</a>`);
  return `
  <header class="top">${MQ_BAR}<div class="wrap">
    <div class="top-row">
      ${back}
      ${ui.page === "live" || !readOnly ? `<img src="/lmvb-logo.svg" alt="" class="logo">${MQ_FLAG}` : ""}
      <h1>${esc(m.name || "Étape")}</h1>
      <span class="savebadge">${saveBadge()}</span>
      ${!readOnly && undoStack.length ? `<button class="b sm sec" type="button" data-act="undo">Annuler</button>` : ""}
    </div>
    <div class="sub">${esc(fmtDate(m.date))}${m.place ? " · " + esc(m.place) : ""} · ${esc(formatRules(cur()))}</div>
    ${divSwitcher()}
    <nav class="tabs" aria-label="Sections de l'étape">${tabs.map(([k, l]) => `<button data-act="tab" data-v="${k}" class="${ui.tab === k ? "on" : ""}">${l}</button>`).join("")}</nav>
  </div></header>
  <main class="wrap">
    ${ui.page === "live" ? `<div class="banner live-banner"><span class="pulse" aria-hidden="true"></span> Résultats en direct, mise à jour automatique.</div>` : (readOnly ? `<div class="banner">Résultats officiels, lecture seule.</div>` : (isDraft(doc) ? `<div class="banner">Brouillon : cette étape n'est pas visible des joueuses et joueurs sur /live. <button type="button" class="b sm" data-act="live-publish">Publier en direct</button></div>` : ""))}
    ${!readOnly ? renderCdAlert() : ""}
    ${!readOnly && !getCode() ? `<div class="banner">Pour publier les scores en direct, enregistre le code organisateur (accueil organisateur).</div>` : ""}
    ${ui.tab === "inscriptions" ? tabInscriptions() : ui.tab === "equipes" ? tabTeams() : ui.tab === "poules" ? tabPools() : ui.tab === "tableau" ? tabBracket() : ui.tab === "conducteur" ? tabConducteur() : ui.tab === "classement" ? tabRanking() : ui.tab === "modalites" ? tabModalites() : ui.tab === "reglement" ? tabReglement() : tabDocs()}
  </main>`;
}

// ---------- Onglet Équipes ----------
function armBtn(key, label, armedLabel, cls = "danger") {
  const on = ui.armed === key;
  return `<button class="b sm ${on ? "armed" : cls}" data-act="arm" data-v="${esc(key)}">${on ? armedLabel : label}</button>`;
}
function tabTeams() {
  const m = doc.meta, teams = C.teamsOf(cur()), n = teams.length;
  const nPools = ui.nPools || C.effectiveRules(cur()).nPools || Math.max(1, Math.round(n / (C.effectiveRules(cur()).poolTarget || 4)));
  const mode = ui.mode || "snake";
  const sizes = C.snakePools(teams.map((t) => t.id), nPools, mode).map((p) => p.length);
  const bad = sizes.some((s) => s < 3 || s > 5);
  return `
  <div class="cols">
  <div class="card"><h2>Réglages de l'étape</h2>
    <label class="f">Nom de l'étape</label><input data-ch="meta" data-k="name" value="${esc(m.name)}">
    <div class="two"><div><label class="f">Date</label><input type="date" data-ch="meta" data-k="date" value="${esc(m.date)}"></div>
    <div><label class="f">Lieu</label><input data-ch="meta" data-k="place" value="${esc(m.place)}"></div></div>
    <p class="muted small">Règles (points, sets, poules, départages) : onglet <button type="button" class="linkish" data-act="tab" data-v="modalites">Modalités</button>, pour l'étape et chaque tableau. Modifiable à tout moment.</p>
    <div class="row mt">${armBtn("deltour", "Supprimer cette étape", "Confirmer la suppression")}</div>
  </div>
  <div class="card"><h2>Équipes (${n})</h2>
    <p class="muted small">Issu de <a href="#/t/${esc(doc.id)}/inscriptions/${ui.div}">Inscriptions / Composer les paires</a>. L'ordre sert au serpentin (meilleure équipe en premier), ajuste avec ↑ ↓. Ajout manuel possible.</p>
    <ol class="list teams">${teams.map((t, i) => `<li><span class="num-badge">${i + 1}</span>
      <input class="grow" data-ch="team-name" data-id="${t.id}" value="${esc(t.name)}" aria-label="Nom de l'équipe">
      <button class="icon" data-act="team-up" data-id="${t.id}" ${i === 0 ? "disabled" : ""} aria-label="Monter">↑</button>
      <button class="icon" data-act="team-down" data-id="${t.id}" ${i === n - 1 ? "disabled" : ""} aria-label="Descendre">↓</button>
      ${ui.armed === "delteam:" + t.id ? `<button class="icon armed" data-act="team-del" data-id="${t.id}" aria-label="Confirmer">Suppr.?</button>` : `<button class="icon" data-act="arm" data-v="delteam:${t.id}" aria-label="Supprimer">✕</button>`}
      ${t.generalForfeit ? `<span class="muted small ff-gen-flag">Forfait général déclaré</span>` : `<button type="button" class="b sm sec ff-gen" data-act="ff-general" data-id="${t.id}">Forfait général</button>`}
    </li>`).join("")}</ol>
    <form data-form="addteam" class="row mt"><input class="grow" name="name" placeholder="Nom / Nom" required><button class="b">Ajouter à la main</button></form>
    <details class="mt"><summary>Coller une liste d'équipes</summary>
      <form data-form="bulk"><textarea name="list" placeholder="Une équipe par ligne, dans l'ordre du classement"></textarea><button class="b mt">Ajouter la liste</button></form>
    </details>
  </div>
  <div class="card"><h2>Générer les poules</h2>
    <p class="muted small">Selon l'ordre de la liste. Poules de 3, 4 ou 5. Matchs créés dans l'ordre des feuilles LMVB (arbitrage compris).</p>
    <label class="f">Mode de répartition</label><select data-ch="mode"><option value="snake" ${mode === "snake" ? "selected" : ""}>Serpentin (1-2-3-4 puis 4-3-2-1)</option><option value="wrap" ${mode === "wrap" ? "selected" : ""}>Retour à la ligne (1-2-3-4 puis 1-2-3-4)</option></select>
    <div class="row"><label class="f grow">Nombre de poules</label><input class="num" type="number" min="1" max="12" value="${nPools}" data-ch="npools"></div>
    <p>${n ? `Tailles : ${sizes.map((s, i) => `Poule ${i + 1} : <b>${s}</b>`).join(" · ")}` : "Ajoute d'abord des équipes."}</p>
    ${bad && n ? `<p class="warn">Attention : une poule n'aurait pas entre 3 et 5 équipes. Change le nombre de poules.</p>` : ""}
    <label class="f">Terrains (optionnel, séparés par des virgules, dans l'ordre des poules)</label><input data-ch="courts" value="${esc(ui.courts || "")}" placeholder="Terrains, séparés par une virgule">
    <div class="row mt">${C.poolsOf(cur()).length ? armBtn("genpools", "Générer les poules", "Remplacer les poules actuelles ?", "") : `<button class="b" data-act="genpools" ${!n || bad ? "disabled" : ""}>Générer les poules</button>`}</div>
  </div>
  </div>`;
}

// ---------- Onglet Poules ----------
function setInputsSide(kind, id, sets, rules, dis, side) {
  const r = C.asRules(rules);
  const rows = C.setSlots(r);
  let h = "";
  for (let i = 0; i < rows; i++) {
    const v = (sets && sets[i] && sets[i][side] != null) ? sets[i][side] : "";
    h += `<span class="set"><input class="num" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next" autocomplete="off" type="number" min="0" max="99" data-ch="${kind}-set" data-id="${id}" data-i="${i}" data-side="${side}" value="${esc(v)}" placeholder="–" ${dis ? "disabled" : ""} aria-label="Set ${i + 1} équipe ${side === 0 ? "A" : "B"}, cible ${C.setTarget(r, i)}"></span>`;
  }
  return h;
}
function setInputs(kind, id, sets, rules, dis) {
  const r = C.asRules(rules);
  const rows = C.setSlots(r);
  let h = "";
  for (let i = 0; i < rows; i++) {
    const s = (sets && sets[i]) || ["", ""];
    const target = C.setTarget(r, i);
    h += `<span class="set"><input class="num" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next" autocomplete="off" type="number" min="0" max="99" data-ch="${kind}-set" data-id="${id}" data-i="${i}" data-side="0" value="${esc(s[0])}" placeholder="–" ${dis ? "disabled" : ""} aria-label="Set ${i + 1} équipe A, cible ${target}"><span class="dash">-</span><input class="num" inputmode="numeric" type="number" min="0" max="99" data-ch="${kind}-set" data-id="${id}" data-i="${i}" data-side="1" value="${esc(s[1])}" placeholder="–" pattern="[0-9]*" enterkeyhint="done" autocomplete="off" ${dis ? "disabled" : ""} aria-label="Set ${i + 1} équipe B, cible ${target}"></span>`;
  }
  const hints = C.scoreHint(sets, r);
  if (hints.length) h += `<span class="warn small">${esc(hints.join(" · "))}</span>`;
  return h;
}
function rankTable(rows, opts = {}) {
  return `<div class="tscroll"><table class="rank"><thead><tr><th>Rg</th><th>Équipe</th><th class="n">J</th><th class="n">V</th><th class="n">D</th><th class="n">Pts</th><th class="n">PM</th><th class="n">PE</th><th class="n">Diff</th><th class="n">Ratio</th></tr></thead><tbody>
  ${rows.map((r) => `<tr class="${opts.q && r.rank <= opts.q ? "q" : ""}"><td><span class="num-badge">${r.rank}</span></td><td>${esc(r.name)}</td><td class="n">${r.played}</td><td class="n">${r.wins}</td><td class="n">${r.losses}</td><td class="n"><b>${r.pts}</b></td><td class="n">${r.pf}</td><td class="n">${r.pa}</td><td class="n">${r.diff > 0 ? "+" : ""}${r.diff}</td><td class="n">${C.fmtRatio(r.ratio)}</td></tr>`).join("")}
  </tbody></table></div>`;
}
function fmtScoreSets(m) {
  if (m.forfeit) return "forfait";
  const s = (m.s || []).filter((x) => x && x[0] !== "" && x[0] != null && x[1] !== "" && x[1] != null);
  return s.length ? s.map((x) => `${x[0]}–${x[1]}`).join("  ") : "–";
}
function matchState(m, phase = "pool") {
  if (C.scoreOf(m.s, m.forfeit, C.rulesOf(cur(), phase))) return "done";
  if (m.live) return "live";
  return "next";
}
function stateLabel(st) { return st === "live" ? "En cours" : st === "done" ? "Terminé" : "À venir"; }
function etaText(est, { plannedOnly } = {}) {
  if (!est) return "";
  if (est.status === "done" || est.status === "bye" || est.status === "live") return plannedOnly ? "" : (est.label || "");
  return est.label || "";
}
function nextPlayBlock() {
  if (!doc) return "";
  const map = Estime.estimateMap(doc);
  const nxt = Estime.nextMatchByTeam(doc, map);
  const rows = [];
  for (const [k, v] of Object.entries(nxt)) {
    const i = k.indexOf(":");
    const div = k.slice(0, i), tid = k.slice(i + 1);
    const view = cur(doc, div);
    const name = C.callName(view, tid);
    if (!name || name === "-") continue;
    const est = v.est || {};
    const clock = est.at ? Estime.fmtClock(est.at) : "";
    const lab = est.status === "live" ? "en cours" : (clock ? `vers ${clock}` : (est.label || ""));
    if (!lab) continue;
    rows.push({ name, lab, label: (v.item && v.item.label) || "", div, live: est.status === "live" });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, "fr"));
  if (!rows.length) return "";
  return `<section class="card"><h2>Ton prochain match</h2>
    <p class="muted small">Heure estimée (Martinique), d'après le plan et l'avancement.</p>
    <ul class="st-list next-play">${rows.map((r) => `<li><span><b>${esc(r.name)}</b><br><span class="muted small">${esc(r.label)} · ${r.div === "F" ? "Féminin" : "Masculin"}</span></span><span class="eta">${esc(r.lab)}</span></li>`).join("")}</ul>
  </section>`;
}
function boardCard(item) {
  const { a, b, label, court, time, state, score, act, eta } = item;
  const when = eta || time || "";
  return `<article class="mc ${state}">
    <div class="mc-top"><span class="st">${state === "live" ? `<span class="pulse"></span>` : ""}${stateLabel(state)}</span>
      <span class="muted small">${esc(label)}${court ? ` – <button type="button" class="court-link" data-act="plan-highlight" data-court="${esc(court)}">Terrain ${esc(court)}</button>` : ""}${when ? " · <span class=\"eta\">" + esc(when) + "</span>" : ""}</span></div>
    <div class="mc-grid">
      <div class="mc-team ${item.wa ? "w" : ""}">${esc(a)}</div>
      <div class="mc-score">${esc(score)}</div>
      <div class="mc-team r ${item.wb ? "w" : ""}">${esc(b)}</div>
    </div>
    ${act || ""}
  </article>`;
}
function collectBoard(view, key) {
  const items = [];
  const tag = C.divLabel(key);
  const poolR = C.rulesOf(view, "pool");
  for (const p of C.poolsOf(view)) {
    C.poolMatches(view, p.id).forEach((m) => {
      const sc = C.scoreOf(m.s, m.forfeit, poolR);
      const state = sc ? "done" : (m.live ? "live" : "next");
      items.push({
        state, teamA: m.a, teamB: m.b, a: C.callName(view, m.a), b: C.callName(view, m.b),
        wa: sc && sc.winner === "A", wb: sc && sc.winner === "B",
        score: fmtScoreSets(m), label: tag + " · Poule " + p.name, court: m.court || p.court, time: m.time, order: m.order ?? 0, key: key + "-p-" + m.id, qKey: "pool:" + key + ":" + m.id, div: key, doneAt: m.doneAt || 0,
      });
    });
  }
  if (E4B.isE4(view)) {
    const { res: e4 } = E4B.resolveE4(view);
    for (const m of E4B.E4_MATCHES) {
      const r = e4[m.n];
      if (r.status === "pending") continue;
      const state = r.status === "done" ? "done" : (r.live ? "live" : "next");
      items.push({
        state, a: C.callName(view, r.a), b: C.callName(view, r.b),
        wa: r.status === "done" && r.winner === r.a, wb: r.status === "done" && r.winner === r.b,
        score: r.status === "done" ? e4ScoreText(r) : "–",
        label: tag + " · " + E4B.e4Title(m.n), time: m.time, court: r.court, order: 1000 + m.n, key: key + "-b-" + m.n, qKey: "br:" + key + ":" + m.n, div: key, doneAt: r.doneAt || 0,
      });
    }
  }
  const br = E4B.isE4(view) ? { spec: { ORDER: [] }, res: {} } : C.resolveBracket(view);
  for (const mid of br.spec.ORDER) {
    const r = br.res[mid];
    if (r.status !== "ready" && r.status !== "done") continue;
    const info = (view.bracket.info || {})[mid] || {};
    const state = r.status === "done" ? "done" : (info.live ? "live" : "next");
    items.push({
      state, a: C.callName(view, r.a), b: C.callName(view, r.b),
      wa: r.status === "done" && r.winner === r.a, wb: r.status === "done" && r.winner === r.b,
      score: r.status === "done" ? (r.forfeit ? "forfait" : C.fmtSets(r.s).replace(/-/g, "–").replace(/, /g, "  ") || "–") : "–",
      label: tag + " · Match " + mid + (br.spec.titles && br.spec.titles[mid] ? " · " + br.spec.titles[mid].replace(/^M\d+\s*·\s*/, "") : ""), time: info.time, court: info.court || (Louis.usesLouis(view) ? Louis.matchTerrain(view, { id: mid, terrain: (br.spec && br.spec.matches && (br.spec.matches.find((m) => m.id === mid) || {}).terrain) || "" }) : ""),
      order: 1000 + mid, key: key + "-b-" + mid, qKey: "br:" + key + ":" + mid, div: key, doneAt: (info && info.doneAt) || (r && r.doneAt) || 0,
    });
  }
  return items;
}
function liveBoard() {
  if (!readOnly) return courtsStrip() + compactBoard();
  // Étape 4 : seulement les matchs de la catégorie affichée (H ou F).
  const items = E4B.isE4(doc) ? collectBoard(cur(doc, ui.div), ui.div) : ["F", "M"].flatMap((k) => collectBoard(cur(doc, k), k));
  const map = doc ? Estime.estimateMap(doc) : {};
  items.forEach((x) => {
    const est = map[x.qKey] || map[x.key];
    if (x.state === "next") x.eta = etaText(est) || x.time || "";
    else if (x.state === "live" && est && est.etaEnd) x.eta = "fin vers " + Estime.fmtClock(est.etaEnd);
  });
  const live = items.filter((x) => x.state === "live");
  const next = items.filter((x) => x.state === "next").slice(0, 8);
  const done = items.filter((x) => x.state === "done").sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 6);
  const e4Plan = E4B.isE4(doc);
  const plan = e4Plan ? "" : ((live.length || next.length || done.length) ? courtPlanCard({ highlight: ui.planHighlight, include7: !!(doc && Conducteur.ensureConducteur(doc).court7) }) : "");
  if (!live.length && !next.length && !done.length) return courtsStrip() + plan + nextPlayBlock();
  return `<section class="live-board">
    ${courtsStrip()}
    ${live.length ? `<h2>En ce moment</h2><div class="mc-list">${live.map(boardCard).join("")}</div>` : ""}
    ${next.length ? `<h2>À suivre</h2><div class="mc-list">${next.map(boardCard).join("")}</div>` : ""}
    ${done.length ? `<h2>Derniers résultats</h2><div class="mc-list">${done.map(boardCard).join("")}</div>` : ""}
    ${nextPlayBlock()}
    ${plan}
  </section>`;
}
function planFoldE4() {
  if (!doc || !E4B.isE4(doc) || !readOnly) return "";
  return `<details class="card plan-fold" data-keep-open="plan-fold"><summary><b>Plan du site</b></summary>${courtPlanCard({ highlight: ui.planHighlight, include7: !!(doc && Conducteur.ensureConducteur(doc).court7) })}</details>`;
}

function compactBoard() {
  const items = collectBoard(cur(doc, ui.div), ui.div);
  const map = doc ? Estime.estimateMap(doc) : {};
  items.forEach((x) => { const est = map[x.qKey] || map[x.key]; if (x.state === "next") x.eta = etaText(est) || x.time || ""; else if (x.state === "live" && est && est.etaEnd) x.eta = "fin vers " + Estime.fmtClock(est.etaEnd); });
  const live = items.filter((x) => x.state === "live");
  const next = items.filter((x) => x.state === "next").slice(0, 2);
  if (!live.length && !next.length) return "";
  return `<details class="card live-mini" data-keep-open="live-mini" ${live.length ? "open" : ""}><summary><b>${live.length ? `${live.length} en cours` : "Rien en cours"}</b> ${next.length ? ` · à suivre : ${orgaE4() && next[0].teamA ? `${esc(teamFullName(cur(doc, next[0].div), next[0].teamA))} contre ${esc(teamFullName(cur(doc, next[0].div), next[0].teamB))}` : `${esc(next[0].a)} – ${esc(next[0].b)}`}` : ""}</summary>
    <div class="mc-list">${live.concat(next).map(boardCard).join("")}</div></details>`;
}
const PLAN_IMG_KEY = (id) => `lmbv:${VER}:planimg:${id}`;

function planMeta(d) {
  return (d && d.meta && d.meta.plan) || {};
}

function planSrcOf(d) {
  const meta = planMeta(d);
  if (d && meta.custom) {
    try {
      const local = localStorage.getItem(PLAN_IMG_KEY(d.id));
      if (local) return local;
    } catch {}
    if (d.id && !API_BASE) return `/api/live/${encodeURIComponent(d.id)}/plan?t=${meta.updated || 0}`;
  }
  return Plan.DEFAULT_PLAN_SRC;
}

function courtPlanCard({ highlight = "", include7 = true, interactive = true, genderOf = null, liveOf = null } = {}) {
  const d = doc;
  const src = planSrcOf(d);
  const meta = planMeta(d);
  const spots = Plan.planHotspots(meta, { includeOptional7: include7 });
  const cd = d ? Conducteur.ensureConducteur(d) : null;
  const marks = spots.map((h) => {
    const on = highlight && String(highlight) === String(h.id);
    const g = genderOf ? genderOf(h.id) : (cd && h.kind === "court" ? Conducteur.courtGender(cd, h.id) : "");
    const live = liveOf ? liveOf(h.id) : !!(cd && cd.live && cd.live[h.id]);
    const tap = interactive && h.kind === "court";
    const cls = ["plan-hot", h.kind, on ? "on" : "", live ? "busy" : "", h.optional ? "optional" : "", g === "M" ? "g-m" : "", g === "F" ? "g-f" : ""].filter(Boolean).join(" ");
    const label = h.id === "7" ? "Terrain 7 optionnel" : (h.kind === "zone" ? h.id : "Terrain " + h.id);
    const gLab = g ? ` (${Plan.genderLabel(g)})` : "";
    const act = tap ? `data-act="plan-tap" data-court="${esc(h.id)}"` : (h.kind === "court" ? `data-act="plan-highlight" data-court="${esc(h.id)}"` : "");
    const tag = tap ? "button" : "span";
    const typ = tap ? `type="button"` : `role="img"`;
    return `<${tag} ${typ} class="${cls}" style="left:${h.left}%;top:${h.top}%;width:${h.width}%;height:${h.height}%" ${act} aria-label="${esc(label + gLab)}">${h.kind === "zone" ? `<span class="plan-hot-lab">${esc(h.id)}</span>` : `<span class="plan-num ${(g || Plan.DEFAULT_COURT_GENDER[h.id] || "") === "M" ? "m" : (g || Plan.DEFAULT_COURT_GENDER[h.id] || "") === "F" ? "f" : "o"}">${esc(h.id)}</span>`}</${tag}>`;
  }).join("");
  return `<div class="card plan-card" id="plan-site">
    <h2>Plan du site</h2>
    <div class="site-plan">${marks}<img src="${esc(src)}" alt="Vue aérienne de la Plage du Coin avec les terrains numérotés, mer en bas" width="2054" height="887"></div>
    <ul class="plan-legend" aria-label="Légende">
      <li><span class="plan-num m">1</span><span class="plan-num m">2</span><span class="plan-num m">3</span> Hommes</li>
      <li><span class="plan-num f">4</span><span class="plan-num f">5</span><span class="plan-num f">6</span> Femmes</li>
      <li><span class="plan-num o">7</span> Optionnel</li>
      <li><b>Finales</b> : 1 et 4</li>
    </ul>
  </div>`;
}

function renderPlanPage() {
  if (!sectionOn("plan") && !site.asOrganiser) return playerChrome("Plan du site", "plan") + hiddenSection("Plan du site");
  return `${playerChrome("Plan du site", "plan", "Plage du Coin, Le Carbet")}
  <main class="wrap">${courtPlanCard({ highlight: ui.planHighlight, include7: true, interactive: false })}</main>`;
}

function highlightCourt(court) {
  ui.planHighlight = String(court || "");
  render();
  const el = document.getElementById("plan-site");
  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
}

function tabPools() {
  const pools = C.poolsOf(cur());
  const unassigned = C.teamsOf(cur()).filter((t) => !t.poolId || !cur().pools[t.poolId]);
  return `
  ${liveBoard()}
  ${!readOnly && unassigned.length ? `<div class="banner">${unassigned.length} équipe(s) sans poule : ${unassigned.map((t) => esc(t.name)).join(", ")}.</div>` : ""}
  ${!pools.length ? `<div class="card"><p>Aucune poule. ${readOnly ? "" : "Génère-les depuis l'onglet <b>Équipes</b>, ou ajoute une poule ci-dessous."}</p></div>` : ""}
  <div class="pools-grid">${pools.map((p) => poolCard(p, unassigned)).join("")}</div>
  ${planFoldE4()}
  ${readOnly ? "" : `<div class="card"><form data-form="addpool" class="row"><input class="grow" name="name" placeholder="Nom de la poule" required><input name="court" placeholder="Terrain" style="max-width:8rem"><button class="b">Ajouter une poule</button></form></div>`}`;
}
function poolCard(p, unassigned) {
  const teams = C.poolTeams(cur(), p.id), matches = C.poolMatches(cur(), p.id), rank = C.rankPool(cur(), p.id);
  const L = (id) => C.LETTERS[teams.findIndex((t) => t.id === id)] || "?";
  const played = matches.filter((m) => C.scoreOf(m.s, m.forfeit, C.rulesOf(cur(), "pool"))).length;
  const sizeWarn = teams.length && (teams.length < 3 || teams.length > 5);
  return `<section class="card pool">
    <div class="pool-head"><h2>Poule ${esc(p.name)}${p.court ? ` · <span class="muted">Terrain ${esc(p.court)}</span>` : ""}</h2><span class="muted">${played}/${matches.length} matchs</span></div>
    <details class="pool-teams" data-keep-open="pt-${p.id}" ${readOnly || !matches.length ? "open" : ""}><summary>${teams.length} équipes${readOnly ? "" : " · nom, terrain, ordre"}</summary>
    ${readOnly ? "" : `<div class="row small-edit"><label>Nom <input data-ch="pool-name" data-id="${p.id}" value="${esc(p.name)}"></label><label>Terrain <input data-ch="pool-court" data-id="${p.id}" value="${esc(p.court || "")}"></label></div>`}
    <ul class="list">${teams.map((t, i) => `<li><span class="num-badge">${C.LETTERS[i]}</span><span class="grow">${esc(t.name)}</span>${readOnly ? "" : `
      <button class="icon" data-act="pt-up" data-id="${t.id}" ${i === 0 ? "disabled" : ""} aria-label="Monter">↑</button>
      <button class="icon" data-act="pt-remove" data-id="${t.id}" aria-label="Retirer de la poule">✕</button>`}</li>`).join("")}</ul>
    ${sizeWarn ? `<p class="warn">Une poule doit avoir entre 3 et 5 équipes (ici ${teams.length}).</p>` : ""}
    ${!readOnly && teams.length < 5 && unassigned.length ? `<div class="row">${comboHTML({ dataCh: "pt-add", attrs: `data-id="${p.id}"`, placeholder: "Ajouter une équipe à la poule…", options: unassigned.map((t) => ({ value: t.id, label: t.name, search: t.name })) })}</div>` : ""}
    </details>
    <h3>Matchs</h3>
    ${matches.map((m, i) => {
      const sc = C.scoreOf(m.s, m.forfeit, C.rulesOf(cur(), "pool"));
      const wa = sc && sc.winner === "A", wb = sc && sc.winner === "B";
      const st = matchState(m);
      return `<div class="pm ${st}${orgaE4() ? " orga-e4" : ""}" id="pm-${esc(m.id)}">
        <div class="pm-top"><span class="st">${st === "live" ? `<span class="pulse"></span>` : ""} ${stateLabel(st)}</span>
        <span class="muted">Match ${i + 1}${m.time ? " · " + esc(m.time) : ""}${m.ref ? " · arb. " + L(m.ref) : ""}${m.forfeit ? ` · <b class="warn">forfait ${m.forfeit === "A" ? L(m.a) : L(m.b)}</b>` : ""}</span>
        ${orgaE4() ? courtBadge(m.court || "", "") : ""}
        ${readOnly ? "" : `${sc ? "" : `<button class="b sm ${m.live ? "armed" : "sec"}" data-act="pm-live" data-id="${m.id}">${m.live ? "Arrêter le direct" : "En cours"}</button>`}`}</div>
        ${orgaE4() && !readOnly ? `<div class="pm-body pm-split">
          <div class="pm-line"><span class="tn ${wa ? "w" : ""}">${orgaTeamHTML(cur(), m.a, L(m.a), false)}</span><span class="sets">${setInputsSide("pm", m.id, m.s, C.rulesOf(cur(), "pool"), !!m.forfeit, 0)}</span></div>
          <div class="pm-line"><span class="tn ${wb ? "w" : ""}">${orgaTeamHTML(cur(), m.b, L(m.b), false)}</span><span class="sets">${setInputsSide("pm", m.id, m.s, C.rulesOf(cur(), "pool"), !!m.forfeit, 1)}</span></div>
        </div>` : `<div class="pm-body"><span class="tn ${wa ? "w" : ""}">${orgaE4() ? orgaTeamHTML(cur(), m.a, L(m.a), false) : `<b>${L(m.a)}</b> ${esc(C.shortName(cur(), m.a))}`}</span>
          <span class="sets">${readOnly ? `<b class="score-read">${sc ? (m.forfeit ? "forfait" : esc(C.fmtSets(m.s).replace(/-/g, "–"))) : "–"}</b>` : setInputs("pm", m.id, m.s, C.rulesOf(cur(), "pool"), !!m.forfeit)}</span>
          <span class="tn r ${wb ? "w" : ""}">${orgaE4() ? orgaTeamHTML(cur(), m.b, L(m.b), true) : `${esc(C.shortName(cur(), m.b))} <b>${L(m.b)}</b>`}</span></div>`}
        ${readOnly ? "" : `<details class="pm-more" data-keep-open="pm-${m.id}" ${m.forfeit ? "open" : ""}><summary>Heure, forfait, supprimer</summary><div class="pm-more-in">
          <label class="f">Heure<input class="time" data-ch="pm-time" data-id="${m.id}" value="${esc(m.time || "")}" placeholder="ex. 11:30" aria-label="Heure"></label>
          <label class="f">Forfait<select class="ff" data-ch="pm-ff" data-id="${m.id}" aria-label="Forfait"><option value="">Pas de forfait</option><option value="A" ${m.forfeit === "A" ? "selected" : ""}>Forfait ${L(m.a)}</option><option value="B" ${m.forfeit === "B" ? "selected" : ""}>Forfait ${L(m.b)}</option></select></label>
          <button class="b sm danger" data-act="pm-del" data-id="${m.id}">Supprimer le match</button></div></details>`}
      </div>`;
    }).join("")}
    ${readOnly ? "" : `<div class="row mt">${comboHTML({ id: "nm-a-" + p.id, value: teams[0] ? teams[0].id : "", placeholder: "Équipe A", options: teams.map((t, i) => ({ value: t.id, label: C.LETTERS[i] + " " + C.shortName(cur(), t.id), search: t.name + " " + C.shortName(cur(), t.id) })) })}<span>contre</span>${comboHTML({ id: "nm-b-" + p.id, value: teams[1] ? teams[1].id : "", placeholder: "Équipe B", options: teams.map((t, i) => ({ value: t.id, label: C.LETTERS[i] + " " + C.shortName(cur(), t.id), search: t.name + " " + C.shortName(cur(), t.id) })) })}<button class="b sm sec" data-act="pm-add" data-id="${p.id}">+ Match</button></div>
      <div class="row mt">${armBtn("regen:" + p.id, "Recréer tous les matchs", "Effacer les scores et recréer ?", "sec")} ${armBtn("delpool:" + p.id, "Supprimer la poule", "Confirmer la suppression")}</div>`}
    <h3>Classement</h3>${rankTable(rank, { q: 2 })}
  </section>`;
}

// ---------- Onglet Tableau (8, 16 ou 32 ; taille 16 = modèle de Louis M1–M30) ----------
const W = 40.0, RH = 3.6, HH = 3.3, BH = HH + 2 * RH;
const LAYOUT16 = (() => {
  const pos = {}, X = [10, 56, 102, 148], XSF = 196, XF = 243;
  for (let i = 0; i < 8; i++) pos[i + 1] = [X[0], 29 + i * 11];
  [[13, 1, 2], [14, 3, 4], [15, 5, 6], [16, 7, 8]].forEach(([m, a, b]) => (pos[m] = [X[1], (pos[a][1] + pos[b][1]) / 2]));
  pos[21] = [X[2], (pos[13][1] + pos[14][1]) / 2]; pos[22] = [X[2], (pos[15][1] + pos[16][1]) / 2];
  [12, 11, 10, 9].forEach((m, i) => (pos[m] = [X[0], 129.5 + i * 16.8]));
  [17, 18, 19, 20].forEach((m, i) => (pos[m] = [X[1], 129.5 + i * 16.8]));
  pos[23] = [X[2], (pos[17][1] + pos[18][1]) / 2]; pos[24] = [X[2], (pos[19][1] + pos[20][1]) / 2];
  pos[25] = [X[3], pos[23][1]]; pos[26] = [X[3], pos[24][1]];
  pos[27] = [XSF, 90]; pos[28] = [XSF, 126]; pos[30] = [XF + 3, 98]; pos[29] = [XF + 3, 140];
  return { pos, X, XSF, XF, pageW: 297, pageH: 210, yWlabel: 21, yWcol: 25.4, yLlabel: 119.6, yLcol: 125.2, yFlabel: 83, note: [198, 21, 91, 59], format: [196, 158, 44, 28], podium: [245, 166], podiumLabel: [244, 182.5] };
})();
function wRoundsOf(spec) {
  const out = [];
  for (let r = 1; spec.W && spec.W[r]; r++) out.push(spec.W[r]);
  return out;
}
function layoutFor(spec) {
  if (spec.size === 16) return LAYOUT16;
  const colW = 46, pitchW = spec.size === 32 ? 12 : 14, pitchL = spec.size === 32 ? 13.2 : 22;
  const y0 = 29, pos = {}, X = [];
  const wr = wRoundsOf(spec);
  const nCols = Math.max(wr.length, spec.lGroups.length) + 2;
  for (let i = 0; i < nCols; i++) X[i] = 10 + i * colW;
  wr[0].forEach((m, i) => (pos[m] = [X[0], y0 + i * pitchW]));
  for (let r = 1; r < wr.length; r++) {
    wr[r].forEach((m, i) => {
      const a = wr[r - 1][2 * i], b = wr[r - 1][2 * i + 1];
      pos[m] = [X[r], (pos[a][1] + pos[b][1]) / 2];
    });
  }
  const lastW = wr[wr.length - 1];
  const yL0 = Math.max(...wr.flat().map((m) => pos[m][1])) + BH + 20;
  spec.lGroups.forEach((grp, gi) => {
    const prev = spec.lGroups[gi - 1];
    if (gi === 0) grp.forEach((m, i) => (pos[m] = [X[gi], yL0 + i * pitchL]));
    else if (prev && grp.length === prev.length) grp.forEach((m, i) => (pos[m] = [X[gi], pos[prev[i]][1]]));
    else grp.forEach((m, i) => {
      const a = prev[2 * i], b = prev[2 * i + 1];
      pos[m] = [X[gi], (pos[a][1] + pos[b][1]) / 2];
    });
  });
  const XSF = X[Math.max(wr.length, spec.lGroups.length)];
  const XF = XSF + colW;
  let midY = (pos[lastW[0]][1] + pos[spec.lGroups[spec.lGroups.length - 1][0]][1]) / 2;
  // 32 places : phases finales au-dessus de la ligne de coupe (impression sur 2 pages A4)
  const split = spec.size === 32 ? yL0 - 12 : null;
  if (split) midY = Math.min(midY, split - 32 - BH - 4);
  const [d1, d2] = spec.demi;
  pos[d1] = [XSF, midY - 18];
  pos[d2] = [XSF, midY + 18];
  pos[spec.finale] = [XF + 3, midY - 10];
  pos[spec.third] = [XF + 3, midY + 32];
  const maxY = Math.max(...Object.values(pos).map((p) => p[1])) + BH + 24;
  const pageW = Math.max(297, XF + 60);
  const pageH = Math.max(210, maxY + 16);
  return { pos, X, XSF, XF, pageW, pageH, yWlabel: 21, yWcol: 25.4, yLlabel: yL0 - 10, yLcol: yL0 - 5.5, yFlabel: midY - 25, note: [XSF, split ? 22 : 8, 90, 36], format: [XSF, pageH - 48, 44, 28], podium: [XF + 2, pageH - 44], podiumLabel: [XF + 1, pageH - 27.5], split };
}
const boxW = (m, spec) => (spec.demi.includes(m) || m === spec.finale || m === spec.third ? 45 : W);
function seedOf(tid) { const i = (cur().bracket.seeds || []).indexOf(tid); return i >= 0 ? i + 1 : null; }
function teamLabel(tid) { const s = seedOf(tid); return `${s ? `<b>TS${s}</b> ` : ""}${esc(C.callName(cur(), tid))}`; }
function srcLabel(br, slot) {
  const [k, v] = slot;
  if (k === "S") { const t = (cur().bracket.seeds || [])[v - 1]; return t && cur().teams[t] ? ["team", teamLabel(t), t] : ["bye", "exempt"]; }
  const r = br.res[v];
  if (r.winner) { const t = k === "W" ? r.winner : r.loser; if (t === C.BYE) return ["bye", "exempt"]; return ["team", teamLabel(t), t]; }
  if (k === "L" && (r.status === "bye" || r.status === "void")) return ["bye", "exempt"];
  return ["ph", (k === "W" ? "Vainq. " : "Perd. ") + "M" + v];
}
function dests(m, spec) {
  const [w, l] = C.dest(m, spec.G);
  if (m === spec.finale) return "V = 1<sup>er</sup> · P = 2<sup>e</sup>";
  if (m === spec.third) return "V = 3<sup>e</sup>";
  return `V→M${w} · ${spec.LB.has(m) ? "P éliminé" : "P→M" + l}`;
}
function bracketBox(br, m, interactive, spec, lay) {
  const [x, y] = lay.pos[m], w = boxW(m, spec), r = br.res[m], info = (cur().bracket.info || {})[m] || {};
  const st = `left:calc(${x}*var(--u));top:calc(${y}*var(--u));width:calc(${w}*var(--u));height:calc(${BH}*var(--u))`;
  const isBye = r.status === "bye" || r.status === "void" || r.status === "waiting-bye";
  if (isBye) {
    const a = srcLabel(br, spec.G[m][0]), b = srcLabel(br, spec.G[m][1]);
    const adv = a[0] !== "bye" ? a : b;
    const [wd] = C.dest(m, spec.G);
    const r1 = wRoundsOf(spec)[0] || [];
    return `<div class="bx bye" style="${st}"><div class="bh"><span class="mn">M${m}</span><span class="dd">pas de match</span></div>
      <div class="byet">${r.status === "void" ? "-" : adv[1]}<br><span class="ex">${r1.includes(m) ? "exempt → directement au" : "qualifié(e) d'office →"} M${wd}</span></div></div>`;
  }
  const sides = spec.G[m].map((slot, k) => {
    const [t, lab, tid] = srcLabel(br, slot);
    const won = r.status === "done" && r.winner === tid, lost = r.status === "done" && r.loser === tid;
    const sets = r.status === "done" ? (r.s || []) : [];
    const cells = [0, 1, 2].map((i) => { const s = sets[i]; return `<div class="sc">${s && s[0] !== "" && s[0] != null ? esc(s[k]) : r.forfeit && i === 0 ? (r.forfeit === (k ? "B" : "A") ? "F" : "") : ""}</div>`; }).join("");
    return `<div class="tr ${won ? "w" : ""} ${lost ? "l" : ""}"><div class="tn ${t === "ph" ? "ph" : ""}">${lab}</div>${cells}</div>`;
  }).join("");
  let whenTime = info.time || "";
  if (doc && r.status !== "done") {
    const est = (ui._estMap || Estime.estimateMap(doc))[`br:${ui.div}:${m}`];
    const lab = etaText(est);
    if (lab) whenTime = lab;
    else {
      const pl = Estime.plannedOfMatch(doc, ui.div, m);
      if (pl.label && !pl.unwritten) whenTime = pl.label;
      else if (pl.unwritten) whenTime = "";
    }
  }
  const when = [whenTime, info.court].filter(Boolean).map(esc).join(" · ");
  const click = interactive && (r.status === "ready" || r.status === "done");
  const liveOn = !!(info.live && r.status !== "done");
  return `<div class="bx ${r.status} ${liveOn ? "live" : ""} ${click ? "click" : ""}" style="${st}" ${click ? `data-act="bm" data-v="${m}" role="button" tabindex="0" aria-label="${r.status === "done" ? "Corriger" : "Saisir"} le résultat du match ${m}"` : ""}>
    <div class="bh"><span class="mn">${spec.titles[m] || "M" + m}</span>${click ? `<span class="go" aria-hidden="true">${r.status === "done" ? "✎" : "Saisir"}</span>` : ""}${when ? `<span class="tt">${when}</span>` : ""}<span class="dd">${dests(m, spec)}</span></div>${sides}</div>`;
}
function bracketSVG(br, spec, lay) {
  const { pos } = lay, color = "var(--c)";
  const yrow = (m, k) => pos[m][1] + HH + RH * (k + 0.5);
  const lines = [];
  for (const [mS, [a, b]] of Object.entries(spec.G)) {
    const m = +mS;
    [a, b].forEach((s, k) => {
      if (s[0] !== "W") return;
      const src = s[1], x1 = pos[src][0] + boxW(src, spec), y1 = pos[src][1] + BH / 2, x2 = pos[m][0], y2 = yrow(m, k);
      const xm = x2 - x1 > 12 ? (m !== spec.demi[1] ? x2 - 3 : x2 - 5.5) : (x1 + x2) / 2;
      const dashed = br.res[src].status === "bye" || br.res[src].status === "void" || br.res[src].status === "waiting-bye";
      lines.push(`<polyline points="${x1.toFixed(2)},${y1.toFixed(2)} ${xm.toFixed(2)},${y1.toFixed(2)} ${xm.toFixed(2)},${y2.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)}" fill="none" stroke="${color}" stroke-width="0.35"${dashed ? ' stroke-dasharray="1,0.8"' : ""}/>`);
    });
  }
  return `<svg class="ln" viewBox="0 0 ${lay.pageW} ${lay.pageH}" preserveAspectRatio="none">${lines.join("")}</svg>`;
}
function bracketSheet(interactive) {
  const spec = C.specOf(cur()), lay = layoutFor(spec), br = C.resolveBracket(cur());
  const { X, XSF, XF, pageW, pageH } = lay;
  const size = spec.size;
  const seedsAll = (cur().bracket.seeds || []).slice(0, size).map((t, i) => (t && cur().teams[t] ? `TS${i + 1} ${esc(C.callName(cur(), t))}` : null)).filter(Boolean);
  const n = seedsAll.length;
  const seeds = n > 16 ? seedsAll.slice(0, 8).concat([`… TS${n} (liste complète dans Têtes de série)`]) : seedsAll;
  const wr1 = wRoundsOf(spec)[0] || [];
  const byesR1 = wr1.filter((m) => br.res[m].status !== "ready" && br.res[m].status !== "done").length;
  const real = spec.ORDER.filter((m) => ["ready", "done", "pending"].includes(br.res[m].status)).length;
  const absent = []; for (let s = 1; s <= size; s++) if (!(cur().bracket.seeds || [])[s - 1]) absent.push(s);
  const nm = (m, k) => { const r = br.res[m]; const t = k === "w" ? r.winner : r.loser; return r.status === "done" && t ? esc(C.callName(cur(), t)) : ""; };
  const col = (x, y, t) => `<div class="col" style="left:calc(${x}*var(--u));top:calc(${y}*var(--u))">${t}</div>`;
  const sec = (x, y, t) => `<div class="sec" style="left:calc(${x}*var(--u));top:calc(${y}*var(--u))">${t}</div>`;
  const cat = C.divLabel(ui.div), cc = ui.div === "M" ? "H" : "F";
  const wLabs = wr1.map((_, i) => null) && wRoundsOf(spec).map((grp, i) => {
    const st = (C.specOf(cur()).STAGE[grp[0]] || "").replace(/^TG · /, "");
    return st || `${i + 1}e tour`;
  });
  const lLabs = spec.lGroups.map((grp) => (spec.STAGE[grp[0]] || "").replace(/^TP · /, "TP "));
  const [nx, ny, nw, nh] = lay.note, [fx, fy, fw, fh] = lay.format, [px, py] = lay.podium, [lx, ly] = lay.podiumLabel;
  return `<div class="de16 ${cc}" data-keep-scroll="de16" style="--pw:${pageW};--ph:${pageH}">
    <div class="hdr" style="left:calc(8*var(--u));right:calc(8*var(--u));top:calc(6*var(--u));height:calc(13*var(--u))"><div class="dbadge">LMVB</div><div class="htxt"><div class="h1">Tableau ${size} double élimination : ${esc(doc.meta.name)} · ${esc(C.divLabel(ui.div))} (${n} équipes${byesR1 ? `, ${byesR1} exemptée${byesR1 > 1 ? "s" : ""}` : ""})</div>
      <div class="h2"><b>${esc(fmtDate(doc.meta.date))}</b>${doc.meta.place ? " · " + esc(doc.meta.place) : ""}</div></div>
      <div class="hright"><div class="sexe">Tableau ${esc(cat.toLowerCase())}</div><div class="phase">${real} matchs</div></div></div>
    ${sec(10, lay.yWlabel, "TABLEAU GAGNANT · 0 défaite")}
    ${wLabs.map((t, i) => col(X[i] + 1, lay.yWcol, t)).join("")}
    ${sec(10, lay.yLlabel, "TABLEAU PERDANT · 1 défaite (2e défaite = éliminé)")}
    ${lLabs.map((t, i) => col(X[i] + 1, lay.yLcol, t)).join("")}
    ${sec(XSF, lay.yFlabel, "PHASES FINALES · élimination directe")}
    ${bracketSVG(br, spec, lay)}
    ${spec.ORDER.map((m) => bracketBox(br, m, interactive, spec, lay)).join("")}
    <div class="note" style="left:calc(${nx}*var(--u));top:calc(${ny}*var(--u));width:calc(${nw}*var(--u));height:calc(${nh}*var(--u))"><h4>Lecture du tableau</h4>
      <b>${n} équipes</b> sur un tableau de ${size}${absent.length ? ` : TS${absent[0]}${absent.length > 1 ? ` à TS${absent[absent.length - 1]}` : ""} absentes, donc <b>${byesR1} exemptée${byesR1 > 1 ? "s" : ""} au 1er tour</b>` : ""}.
      <b>${real} matchs réels</b>. À 4 équipes, <b>demi-finales croisées</b> puis finale et match pour la 3e place.<br>
      <b>Têtes de série :</b> ${seeds.join(" · ") || "à remplir"}.</div>
    <div class="note" style="left:calc(${fx}*var(--u));top:calc(${fy}*var(--u));width:calc(${fw}*var(--u));height:calc(${fh}*var(--u))"><h4>Format</h4>${esc(formatRules(cur(), "bracket"))} Finales : ${esc(formatRules(cur(), "finals"))}. Arbitrage : l'équipe qui vient de perdre sur le terrain, ou une équipe éliminée.</div>
    <div class="pod" style="left:calc(${px}*var(--u));top:calc(${py}*var(--u))"><div style="height:calc(10*var(--u))">2<span>${nm(spec.finale, "l")}</span></div><div style="height:calc(14*var(--u))">1<span>${nm(spec.finale, "w")}</span></div><div style="height:calc(7*var(--u))">3<span>${nm(spec.third, "w")}</span></div></div>
    <div class="col" style="left:calc(${lx}*var(--u));top:calc(${ly}*var(--u));text-transform:none">Podium</div>
    <div class="foot" style="left:calc(8*var(--u));right:calc(8*var(--u));bottom:calc(4*var(--u))"><span>LMVB · Tableau ${size} double élimination${size === 16 ? " (formule FFvolley)" : ""} · ${esc(cat)}</span><span>${esc(doc.meta.name)}</span></div>
  </div>`;
}
function tabBracket() {
  if (E4B.isE4(doc)) return tabE4Bracket();
  if (Louis.usesLouis(cur())) return tabLouisBracket();
  const teams = C.teamsOf(cur()), seeds = cur().bracket.seeds || [];
  const used = new Set(seeds.filter(Boolean));
  const nAuto = C.pairsOf(cur()).length || teams.length;
  const nTeams = C.nTeamsOf(cur());
  const size = C.sizeOf(cur());
  const autoSize = C.autoSizeFor(nTeams || 16);
  const manualN = cur().bracket.nTeams != null && cur().bracket.nTeams > 0;
  const manualS = cur().bracket.size === 8 || cur().bracket.size === 16 || cur().bracket.size === 32;
  const seedEditor = readOnly ? "" : `<div class="card"><h2>Taille du tableau</h2>
    <p class="muted small">${nAuto ? `${nAuto} paire${nAuto > 1 ? "s" : ""} inscrite${nAuto > 1 ? "s" : ""}` : "Aucune paire inscrite pour l'instant"}. Jusqu'à 32 équipes : la taille du tableau s'ajuste (8, 16 ou 32), les places vides deviennent des exempts.</p>
    ${formulaPicker()}
    <div class="two"><div><label class="f">Nombre d'équipes</label>
      <input class="num" type="number" min="2" max="32" data-ch="nteams" value="${esc(nTeams || "")}" placeholder="${nAuto || ""}">
      <p class="muted small">${manualN ? `Valeur forcée (le compteur d'inscriptions est à ${nAuto}).` : "Défini automatiquement d'après les inscriptions."}</p>
    </div><div><label class="f">Taille du tableau</label>
      <select data-ch="bsize">
        <option value="auto" ${manualS ? "" : "selected"}>Automatique (${autoSize})</option>
        <option value="8" ${cur().bracket.size === 8 ? "selected" : ""}>8 équipes</option>
        <option value="16" ${cur().bracket.size === 16 ? "selected" : ""}>16 équipes (modèle Louis, M1–M30)</option>
        <option value="32" ${cur().bracket.size === 32 ? "selected" : ""}>32 équipes</option>
      </select>
    </div></div>
    ${manualN || manualS ? `<div class="row mt"><button class="b sm sec" data-act="bracket-auto">Revenir à l'automatique</button></div>` : ""}
    <details data-keep-open="seeds-gen" ${seeds.filter(Boolean).length ? "" : "open"} class="mt"><summary>Têtes de série (TS1 à TS${size})</summary>
    <p class="muted small">Depuis les poules (tous les 1ers, puis les 2es…), l'ordre des inscriptions, ou à la main. Les places vides deviennent des exempts.</p>
    <div class="row">${armBtnIf(seeds.some(Boolean) && Object.keys(cur().bracket.results || {}).length, "seedpools", "Remplir depuis les poules", "Les résultats du tableau seront à ressaisir. Confirmer ?")}
      ${armBtnIf(seeds.some(Boolean) && Object.keys(cur().bracket.results || {}).length, "seedorder", "Remplir depuis l'ordre des équipes", "Confirmer ?")}
      ${armBtnIf(seeds.some(Boolean) && Object.keys(cur().bracket.results || {}).length, "seedinsc", "Remplir depuis les inscriptions", "Confirmer ?")}</div>
    ${teams.length > size ? `<p class="warn">${teams.length} équipes : le tableau a ${size} places, seules les ${size} premières têtes de série y entrent.</p>` : ""}
    ${teams.length <= size && seeds.some(Boolean) && teams.some((t) => !used.has(t.id)) ? `<p class="warn">${teams.filter((t) => !used.has(t.id)).length} équipe(s) sans place dans le tableau : utilise « Remplir depuis… » ou choisis-les ci-dessous.</p>` : ""}
    <div class="seedgrid">${Array.from({ length: size }, (_, i) => `<label><b>TS${i + 1}</b></label>${comboHTML({ dataCh: "seed", attrs: `data-i="${i}"`, value: seeds[i] || "", blank: "exempt", placeholder: "Rechercher une équipe…", options: teams.map((t) => ({ value: t.id, label: t.name, search: t.name, disabled: used.has(t.id) && seeds[i] !== t.id })) })}`).join("")}</div>
  </details></div>`;
  return `${quickScoreBar(C.resolveBracket(cur()))}${seedEditor}
  <div class="card"><div class="row"><h2 class="grow">Tableau double élimination · ${size} places</h2>
    <button class="icon" data-act="zoom" data-v="-1" aria-label="Réduire">−</button><button class="icon" data-act="zoom" data-v="1" aria-label="Agrandir">+</button></div>
    ${readOnly ? "" : `<p class="muted small">Touche un match « Saisir » (ou ✎ pour corriger) (vainqueur avance, perdant vers le tableau perdant).</p>`}
    <div class="bracket-scroll" data-keep-scroll="bscroll" style="--u:${(4.6 * ui.zoom).toFixed(2)}px">${bracketSheet(!readOnly)}</div>
  </div>`;
}
// Accès direct : matchs prêts à saisir et derniers scores à corriger (1 tap → fiche).
function quickScoreBar(br) {
  if (readOnly) return "";
  const d = cur(), spec = br.spec;
  const title = (m) => (spec.titles && spec.titles[m]) || "M" + m;
  const ready = spec.ORDER.filter((m) => br.res[m].status === "ready");
  const done = spec.ORDER.filter((m) => br.res[m].status === "done")
    .sort((a, b) => (((d.bracket.results || {})[b] || {}).doneAt || 0) - (((d.bracket.results || {})[a] || {}).doneAt || 0)).slice(0, 4);
  if (!ready.length && !done.length) return "";
  const chip = (m, kind) => {
    const r = br.res[m];
    const sc = kind === "done" ? (r.forfeit ? "forfait" : C.fmtSets(r.s)) : "";
    return `<button type="button" class="qchip ${kind}" data-act="bm" data-v="${m}"><b>${esc(title(m))}</b> ${esc(C.callName(d, r.a))} – ${esc(C.callName(d, r.b))}${sc ? ` <span class="qsc">${esc(sc)}</span>` : ""}</button>`;
  };
  return `<div class="card quick-score"><h2>Saisie rapide</h2>
    ${ready.length ? `<p class="muted small">Matchs prêts : touche un match, tape le score, Valider.</p><div class="qchips">${ready.map((m) => chip(m, "ready")).join("")}</div>` : ""}
    ${done.length ? `<p class="muted small mt">Corriger un score récent :</p><div class="qchips">${done.map((m) => chip(m, "done")).join("")}</div>` : ""}
  </div>`;
}
function formulaPicker() {
  if (readOnly) return "";
  const d = cur(), cap = Louis.louisCapacity(d), n = C.nTeamsOf(d), isL = Louis.usesLouis(d);
  const over = Louis.louisOverflow(d);
  const v = d.bracket.formula === "ffvolley" ? "ffvolley" : "louis";
  const note = v === "louis" && over && !isL
    ? `<p class="muted small">${n} équipes : plus que les ${cap} places de la feuille de Louis, le tableau généré (${C.sizeOf(d)} places, exempts automatiques) est utilisé.</p>`
    : v === "louis" && over && isL
      ? `<p class="warn">${n} équipes pour ${cap} places sur la feuille de Louis : choisis « Tableau généré » pour faire entrer tout le monde (scores du tableau à ressaisir).</p>`
      : "";
  return `<label class="f">Formule du tableau</label><select data-ch="bformula">
      <option value="louis" ${v === "louis" ? "selected" : ""}>Feuille de Louis (${cap} places ; au-delà, tableau généré)</option>
      <option value="ffvolley" ${v === "ffvolley" ? "selected" : ""}>Tableau généré (8, 16 ou 32 places)</option>
    </select>${note}`;
}
function armBtnIf(cond, key, label, armedLabel) {
  return cond ? armBtn(key, label, armedLabel, "sec") : `<button class="b sm sec" data-act="${key}">${label}</button>`;
}
function openMatchSheet(m) {
  document.querySelectorAll(".toast").forEach((x) => x.remove());
  const br = C.resolveBracket(cur()), r = br.res[m], spec = br.spec;
  if (!(r.status === "ready" || r.status === "done")) return;
  const res = (cur().bracket.results || {})[m];
  const sets = res && res.a === r.a && res.b === r.b ? res.s : null;
  const ff = res && res.a === r.a && res.b === r.b ? res.forfeit : "";
  const info = (cur().bracket.info || {})[m] || {};
  const [w, l] = C.dest(m, spec.G);
  const brRules = C.rulesOf(cur(), (function(){ const spec = C.specOf(cur()); return (spec.demi.includes(m) || m === spec.finale || m === spec.third) ? "finals" : "bracket"; })());
  const rows = C.setSlots(brRules);
  let setRows = "";
  for (let i = 0; i < rows; i++) {
    const s = (sets && sets[i]) || ["", ""];
    setRows += `<div class="setrow"><span class="l">Set ${i + 1} (${C.setTarget(brRules, i)} pts)</span><input class="num" type="number" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next" autocomplete="off" id="bs-${i}-0" value="${esc(s[0])}" aria-label="Set ${i + 1} ${esc(C.shortName(cur(), r.a))}"><span>-</span><input class="num" type="number" inputmode="numeric" pattern="[0-9]*" enterkeyhint="${i === rows - 1 ? "done" : "next"}" autocomplete="off" id="bs-${i}-1" value="${esc(s[1])}" aria-label="Set ${i + 1} ${esc(C.shortName(cur(), r.b))}"></div>`;
  }
  $sheet.innerHTML = `<div class="sheet-in"><div class="row"><h2 class="grow">M${m} · ${esc(spec.STAGE[m])}</h2><button class="icon" data-act="sheet-close" aria-label="Fermer">✕</button></div>
    <p class="muted small">Vainqueur → ${w ? "M" + w : m === spec.finale ? "1re place" : "3e place"} · Perdant → ${m === spec.finale ? "2e place" : m === spec.third ? "4e place" : spec.LB.has(m) ? "éliminé" : "M" + l}</p>
    <div class="vs"><b>A</b> ${esc(C.teamName(cur(), r.a))}<br><b>B</b> ${esc(C.teamName(cur(), r.b))}</div>
    <div class="setrow head"><span class="l"></span><span class="hh">A</span><span></span><span class="hh">B</span></div>
    ${setRows}
    <label class="f">Forfait</label><select id="bs-ff"><option value="">Pas de forfait</option><option value="A" ${ff === "A" ? "selected" : ""}>Forfait de A (${esc(C.shortName(cur(), r.a))})</option><option value="B" ${ff === "B" ? "selected" : ""}>Forfait de B (${esc(C.shortName(cur(), r.b))})</option></select>
    ${Louis.usesLouis(cur()) ? openLouisEditors(m) : `<div class="two"><div><label class="f">Heure</label><input id="bs-time" value="${esc(info.time || "")}" placeholder="Heure"></div><div><label class="f">Terrain (T)</label><input id="bs-court" value="${esc(info.court || "")}" placeholder="Terrain"></div></div>`}
    <p class="err" id="bs-err"></p>
    ${r.status !== "done" ? `<div class="row mt"><button class="b sm ${info.live ? "armed" : "sec"}" data-act="bm-live" data-v="${m}">${info.live ? "Retirer « en cours »" : "Marquer en cours"}</button></div>` : ""}
    <div class="row sheet-foot"><button class="b grow" data-act="bm-save" data-v="${m}">Valider</button>${res ? `<button class="b danger" data-act="bm-clear" data-v="${m}">Effacer</button>` : ""}</div></div>`;
  $sheet.classList.remove("hidden"); $sheet.setAttribute("aria-hidden", "false");
  setTimeout(() => document.getElementById("bs-0-0")?.focus(), 50);
}
function e4ScoreText(r) {
  if (r.forfeit) return "forfait";
  return C.fmtSets(r.s).replace(/-/g, "–").replace(/, /g, "  ") || "–";
}
function tabE4Bracket() {
  const view = cur();
  const { res, complete } = E4B.resolveE4(view);
  const groups = [];
  E4B.E4_MATCHES.forEach((m) => {
    let g = groups[groups.length - 1];
    if (!g || g.time !== m.time) { g = { time: m.time, list: [] }; groups.push(g); }
    g.list.push(m);
  });
  const sideRow = (x, id, r, isA) => {
    const done = r.status === "done";
    const win = done && r.winner === id, lose = done && r.loser === id;
    let sc = "";
    if (done) {
      if (r.forfeit) sc = lose ? "Forfait" : "";
      else sc = (r.s || []).filter((z) => z && z[0] !== "" && z[1] !== "").map((z) => z[isA ? 0 : 1]).join(" ");
    }
    const nm = id
      ? (orgaE4() ? `<span class="e4-tn">${orgaTeamHTML(view, id, "", false)}<small>${esc(E4B.slotLabel(x))}</small></span>` : `<span class="e4-tn">${esc(C.callName(view, id))}<small>${esc(E4B.slotLabel(x))}</small></span>`)
      : `<span class="e4-tn"><span class="e4-slot ${x.k}">${esc(E4B.slotLabel(x))}</span></span>`;
    return `<div class="e4-side ${win ? "w" : ""} ${lose ? "lo" : ""}">${nm}<span class="e4-sc">${esc(sc)}</span></div>`;
  };
  const cardOf = (m) => {
    const r = res[m.n];
    const fin = m.label === "Finale" || m.label === "Petite finale";
    const cls = fin ? "fin" : (m.label ? "semi" : "");
    const badge = fin ? m.label : m.id;
    const extra = !fin && m.label ? m.label : "";
    const stState = r.status === "done" ? "done" : (r.live ? "live" : (r.status === "ready" ? "next" : ""));
    const stText = r.status === "done" ? (r.forfeit ? "Forfait" : "Terminé") : (r.live ? "En cours" : (r.status === "ready" ? "À venir" : ""));
    const court = r.court && r.status !== "done" ? " · Terrain " + r.court : "";
    const click = !readOnly && r.a && r.b;
    const attrs = click ? `data-act="e4m" data-v="${m.n}" role="button" tabindex="0"` : "";
    const chip = stText ? `<span class="st ${stState}">${esc(stText + court)}</span>` : "";
    const cbadge = orgaE4() && r.status !== "done" ? courtBadge(r.court || "", "") : "";
    return `<div class="e4-match ${cls} ${r.live ? "live" : ""} ${r.status === "done" ? "done" : ""} ${click ? "btn" : ""}" ${attrs}><div class="mh"><span class="mid">${esc(badge)}</span>${esc(extra)}${chip}</div>${cbadge ? `<div class="e4-cbadge">${cbadge}</div>` : ""}
      <div class="vs">${sideRow(m.a, r.a, r, true)}${sideRow(m.b, r.b, r, false)}</div></div>`;
  };
  const rows = groups.map((g) => `<div class="e4-row">
      <div class="e4-time">${esc(g.time)}</div>
      <div class="e4-cards">${g.list.map(cardOf).join("")}</div>
    </div>`).join("");
  const nom = ui.div === "F" ? "Féminin" : "Masculin";
  const intro = complete
    ? "Les places viennent du classement des poules : victoires, puis ratio de points, puis confrontation directe."
    : "Le tableau se remplit tout seul dès que les 3 poules sont terminées (victoires, puis ratio de points, puis confrontation directe).";
  return `<h2 class="e4-h">Tableau final · ${nom}</h2>
  <section class="card">
    <p>${intro} Les places 1 à 4 sont exemptées du premier tour (M1 à M4).</p>
    <div class="e4-legend"><span class="e4-slot p">Place n : rang issu des poules</span><span class="e4-slot g">Gagnant Mx : vainqueur du match x</span><span class="e4-slot l">Perdant Mx : perdant du match x</span></div>
    ${readOnly ? "" : `<p class="muted small">Touche un match prêt pour saisir le score ou un forfait. Les vainqueurs et les perdants avancent seuls.</p>`}
    <div class="e4-rows">${rows}</div>
  </section>
  <p class="muted small"><a href="/etape-4">Voir la page de l'étape (poules, matchs, tableau)</a></p>`;
}
function openE4Sheet(n) {
  document.querySelectorAll(".toast").forEach((x) => x.remove());
  const view = cur(), r = E4B.resolveE4(view).res[n];
  if (!r || !r.a || !r.b) return;
  const rules = C.rulesOf(view, E4B.e4Phase(n)), rows = C.setSlots(rules);
  const sv = (view.bracket.e4res || {})[n];
  const same = sv && sv.a === r.a && sv.b === r.b;
  const sets = same ? sv.s : null, ff = same ? (sv.forfeit || "") : "";
  let setRows = "";
  for (let i = 0; i < rows; i++) {
    const s = (sets && sets[i]) || ["", ""];
    setRows += `<div class="setrow"><span class="l">Set ${i + 1} (${C.setTarget(rules, i)} pts)</span><input class="num" type="number" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next" autocomplete="off" id="bs-${i}-0" value="${esc(s[0])}"><span>–</span><input class="num" type="number" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next" autocomplete="off" id="bs-${i}-1" value="${esc(s[1])}"></div>`;
  }
  const def = E4B.e4Def(n);
  $sheet.innerHTML = `<div class="sheet-in"><div class="row"><h2 class="grow">${esc(E4B.e4Title(n))}</h2><button class="icon" data-act="sheet-close" aria-label="Fermer">✕</button></div>
    <p class="muted small">${esc(ui.div === "F" ? "Féminin" : "Masculin")} · ${esc(def.time)} · ${esc(formatRules(view, E4B.e4Phase(n)))}</p>
    <div class="vs"><b>A</b> ${esc(C.teamName(view, r.a))}<br><b>B</b> ${esc(C.teamName(view, r.b))}</div>
    <div class="setrow head"><span class="l"></span><span class="hh">A</span><span></span><span class="hh">B</span></div>
    ${setRows}
    <label class="f">Forfait</label><select id="bs-ff"><option value="">Pas de forfait</option><option value="A" ${ff === "A" ? "selected" : ""}>Forfait de A (${esc(C.shortName(view, r.a))})</option><option value="B" ${ff === "B" ? "selected" : ""}>Forfait de B (${esc(C.shortName(view, r.b))})</option></select>
    <p class="err" id="bs-err"></p>
    <div class="row sheet-foot"><button class="b grow" data-act="e4-save" data-v="${n}">Valider</button>${r.status === "done" ? `<button class="b danger" data-act="e4-clear" data-v="${n}">Effacer</button>` : ""}</div></div>`;
  $sheet.classList.remove("hidden"); $sheet.setAttribute("aria-hidden", "false");
  setTimeout(() => document.getElementById("bs-0-0")?.focus(), 50);
}
function courtsStrip() {
  if (!doc || !E4B.isE4(doc)) return "";
  const cd = Conducteur.ensureConducteur(doc);
  const courts = (cd.courts || []).filter((c) => c !== "7" || cd.court7);
  const q = Conducteur.fullQueue(doc);
  const lives = cd.live || {};
  const free = courts.filter((c) => !lives[c]);
  const chips = courts.map((c) => {
    const live = lives[c];
    if (!live) return `<li class="e4-court free"><b>Terrain ${esc(c)}</b><span>Libre</span></li>`;
    const it = q.find((x) => x.key === live.key) || live;
    const view = cur(doc, live.div || it.div);
    return `<li class="e4-court busy"><b>Terrain ${esc(c)}</b><span>En cours : ${esc(it.label || "")}</span><small>${esc(C.callName(view, live.a || it.a))} – ${esc(C.callName(view, live.b || it.b))}</small></li>`;
  }).join("");
  const freeFor = (dv) => free.filter((c) => Conducteur.courtFitsDiv(doc, c, dv));
  const part = (lab, list) => lab + " : " + (list.length ? list.join(", ") : "aucun");
  const msg = free.length ? "Terrains libres, " + part("hommes", freeFor("M")) + " ; " + part("femmes", freeFor("F")) + "." : "Tous les terrains sont occupés.";
  return `<section class="card e4-courts"><h2>Terrains</h2><p class="muted small">${esc(msg)}</p><ul>${chips}</ul></section>`;
}
function e4RankingTab(fr, pools) {
  const view = cur();
  const { res } = E4B.resolveE4(view);
  const pod = E4B.podium(res);
  const done = pod.some((p) => p.id);
  const items = pod.map((p) => `<li><span class="num-badge">${p.place}</span><span>${p.id ? esc(C.callName(view, p.id)) : "à jouer"}</span></li>`).join("");
  const podium = `<div class="card"><h2>Podium</h2>${done ? `<ul class="e4-podium">${items}</ul>` : `<p class="muted">Le podium s'affiche après la finale et la petite finale.</p>`}</div>`;
  const grid = pools.map((p) => `<div><h3>Poule ${esc(p.name)}</h3>${rankTable(C.rankPool(view, p.id), { q: 0 })}</div>`).join("");
  const poolBlock = pools.length ? `<div class="card wide"><h2>Classements des poules</h2><div class="pools-grid">${grid}</div></div>` : "";
  return `<div class="cols2">${podium}${poolBlock}</div>`;
}


// Espace organisateur, étape 4 : les deux prénoms de chaque équipe en avant, nom complet en plus petit.
function orgaE4() { return !readOnly && !!doc && E4B.isE4(doc); }
function teamFullName(view, id) {
  const t = view && view.teams && id ? view.teams[id] : null;
  return t && t.name ? String(t.name) : C.teamName(view, id);
}
function teamFirstNames(view, id) {
  if (!id) return "";
  if (id === C.BYE) return "exempt";
  const full = teamFullName(view, id);
  const parts = String(full || "").split("/").map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) return parts.map((p) => p.split(/\s+/)[0]).join(" & ");
  return full || C.callName(view, id);
}
function teamPlayers(view, id) {
  const full = teamFullName(view, id);
  const parts = String(full || "").split("/").map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts : [full || ""];
}
function orgaTeamHTML(view, id, letter, right) {
  // Un joueur par ligne, prénom et nom exacts du document.
  const L = letter ? `<b class="orga-letter">${esc(letter)}</b>` : "";
  const lines = teamPlayers(view, id).map((p) => `<span class="orga-player">${esc(p)}</span>`).join("");
  return `<span class="orga-names stacked">${L}<span class="orga-players">${lines}</span></span>`;
}
function courtBadge(court, planned) {
  if (court) return `<span class="court-badge">Terrain ${esc(court)}</span>`;
  if (planned) return `<span class="court-badge planned">Prévu terrain ${esc(planned)}</span>`;
  return `<span class="court-badge none">Terrain à attribuer</span>`;
}
function plannedCourtOf(view, div, phase, id) {
  if (phase !== "bracket") return "";
  try { const s = Conducteur.suggestCourts(doc, { phase: "bracket", div, id, court: "" }); return s.length ? s[0].court : ""; } catch (e) { return ""; }
}

function closeSheet() { $sheet.classList.add("hidden"); $sheet.setAttribute("aria-hidden", "true"); $sheet.innerHTML = ""; }

// ---------- Onglet Classement ----------
function pathText(br, tid) {
  return C.bracketPath(cur(), br, tid).map((p) => p.bye ? `M${p.m} exempt` : p.next ? `M${p.m} à jouer c. ${esc(C.shortName(cur(), p.vs))}` : `M${p.m} ${p.won ? "gagné" : "perdu"} c. ${esc(C.shortName(cur(), p.vs))}${p.forfeit ? " (forfait)" : p.s ? " " + esc(C.fmtSets(p.me === "A" ? p.s : p.s.map((s) => [s[1], s[0]]))) : ""}`).join(" → ");
}
function finalTable(fr, opts = {}) {
  return `<div class="tscroll"><table class="rank big"><thead><tr><th>Place</th><th>Équipe</th><th class="n">J</th><th class="n" title="Matchs gagnés">V</th><th class="n" title="Matchs perdus">D</th><th class="n" title="Points marqués">PM</th><th class="n" title="Points encaissés">PE</th><th class="n">Diff</th><th class="n">Ratio</th><th class="n" title="Sets gagnés-perdus">Sets</th><th class="n" title="Points marqués par match">Moy.</th></tr></thead><tbody>
  ${fr.rows.map((r, i) => `<tr class="${r.place && r.place <= 3 ? "pod" + r.place : ""}"><td><span class="num-badge">${r.place ?? (fr.complete ? "–" : i + 1)}</span></td><td>${esc(r.name)}</td><td class="n">${r.played}</td><td class="n">${r.wins}</td><td class="n">${r.losses}</td><td class="n">${r.pf}</td><td class="n">${r.pa}</td><td class="n">${r.diff > 0 ? "+" : ""}${r.diff}</td><td class="n">${C.fmtRatio(r.ratio)}</td><td class="n">${r.sw}-${r.sl}</td><td class="n">${r.avg.toFixed(1).replace(".", ",")}</td></tr>`).join("")}
  </tbody></table></div>`;
}
function statsBlock(fr) {
  const rows = fr.rows.filter((r) => r.played);
  if (!rows.length) return `<p class="muted">Pas encore de match joué.</p>`;
  const best = (f, inv) => rows.slice().sort((a, b) => (inv ? f(a) - f(b) : f(b) - f(a)))[0];
  const bigWin = rows.filter((r) => r.bestWin).sort((a, b) => b.bestWin.diff - a.bestWin.diff)[0];
  const totalMatches = rows.reduce((s, r) => s + r.played, 0) / 2, totalPts = rows.reduce((s, r) => s + r.pf, 0);
  const att = best((r) => r.pf / r.played), def = best((r) => r.pa / r.played, true), unb = rows.filter((r) => r.losses === 0 && r.played);
  return `<ul class="stats">
    <li><b>${totalMatches}</b> matchs joués · <b>${totalPts}</b> points marqués · moyenne <b>${totalMatches ? (totalPts / totalMatches).toFixed(1).replace(".", ",") : 0}</b> points par match</li>
    ${bigWin ? `<li>Plus large victoire : <b>${esc(bigWin.name)}</b> (+${bigWin.bestWin.diff}, ${esc(bigWin.bestWin.label)})</li>` : ""}
    <li>Meilleure attaque : <b>${esc(att.name)}</b> (${(att.pf / att.played).toFixed(1).replace(".", ",")} pts marqués par match)</li>
    <li>Meilleure défense : <b>${esc(def.name)}</b> (${(def.pa / def.played).toFixed(1).replace(".", ",")} pts encaissés par match)</li>
    ${unb.length ? `<li>Invaincu(e)s : ${unb.map((r) => `<b>${esc(r.name)}</b>`).join(", ")}</li>` : ""}
  </ul>`;
}
function tabRanking() {
  const fr = C.finalRanking(cur()), pools = C.poolsOf(cur());
  if (E4B.isE4(cur())) return e4RankingTab(fr, pools);
  const inBracket = fr.rows.filter((r) => (cur().bracket.seeds || []).includes(r.id));
  return `<div class="cols2">
  <div class="card wide"><h2>${fr.complete ? "Classement final" : "Classement provisoire"}</h2>
    <p class="muted small">${fr.complete ? "Places 1 à 4 d'après les finales, puis selon le tour d'élimination du tableau perdant. " : "Le classement devient définitif quand la finale est jouée. "}Toutes les rencontres comptent (poules et tableau). Ratio = points marqués ÷ encaissés (∞ si aucun point encaissé).</p>
    ${finalTable(fr)}</div>
  <div class="card"><h2>Statistiques</h2>${statsBlock(fr)}</div>
  ${inBracket.length ? `<div class="card"><h2>Parcours dans le tableau</h2><ul class="list paths">${inBracket.map((r) => `<li><div><b>${esc(r.name)}</b><br><span class="muted small">${pathText(fr.br, r.id) || "pas encore joué"}</span></div></li>`).join("")}</ul></div>` : ""}
  ${pools.length ? `<div class="card wide"><h2>Classements des poules</h2><div class="pools-grid">${pools.map((p) => `<div><h3>Poule ${esc(p.name)}</h3>${rankTable(C.rankPool(cur(), p.id), { q: Number(C.effectiveRules(cur()).qualifiers) || 0 })}</div>`).join("")}</div></div>` : ""}
  </div>`;
}


function pointsField(name, val) {
  const n = Number(val) || 21;
  const custom = n !== 15 && n !== 21;
  return `<div class="pts-field"><select name="${name}" data-points>
    <option value="15" ${n === 15 ? "selected" : ""}>15 points</option>
    <option value="21" ${n === 21 ? "selected" : ""}>21 points</option>
    <option value="custom" ${custom ? "selected" : ""}>Autre…</option>
  </select><input class="num" name="${name}Custom" type="number" min="1" max="99" value="${n}" ${custom ? "" : "hidden"} aria-label="Points personnalisés"></div>`;
}
function winSetsField(name, val) {
  return `<select name="${name}"><option value="1" ${Number(val) !== 2 ? "selected" : ""}>1 set gagnant</option><option value="2" ${Number(val) === 2 ? "selected" : ""}>2 sets gagnants</option></select>`;
}
function ptsVal(data, name) {
  if (data[name] === "custom") return Math.max(1, Math.min(99, +data[name + "Custom"] || 21));
  return Math.max(1, +data[name] || 21);
}
function rulesFromForm(data, prefix) {
  const p = prefix ? prefix + "_" : "";
  return {
    pointsPool: ptsVal(data, p + "pointsPool"),
    pointsBracket: ptsVal(data, p + "pointsBracket"),
    pointsFinals: ptsVal(data, p + "pointsFinals"),
    winSetsPool: +data[p + "winSetsPool"] === 2 ? 2 : 1,
    winSetsBracket: +data[p + "winSetsBracket"] === 2 ? 2 : 1,
    winSetsFinals: +data[p + "winSetsFinals"] === 2 ? 2 : 1,
    tieBreak: Math.max(1, +data[p + "tieBreak"] || 15),
    nPools: data[p + "nPools"] ? Math.max(1, Math.min(12, +data[p + "nPools"])) : null,
    poolTarget: Math.max(3, Math.min(5, +data[p + "poolTarget"] || 4)),
    qualifiers: Math.max(0, Math.min(5, +data[p + "qualifiers"] || 0)),
    tiebreak: String(data[p + "tiebreak"] || "wins,ratio,h2h,pf").split(",").map((s) => s.trim()).filter((k) => C.TIEBREAK_OPTS.some((o) => o.id === k)),
  };
}

function tabReglement() {
  const fivb = "2 sets gagnants de 21 points (écart de 2 ; en cas d'égalité 20-20, le set continue : 22-20, 23-21, etc.). Set décisif à 15 points, écart de 2.";
  const hasDoc = !!doc;
  const nowPool = hasDoc ? formatRules(cur(), "pool") : "";
  const nowBr = hasDoc ? formatRules(cur(), "bracket") : "";
  const nowFi = hasDoc ? formatRules(cur(), "finals") : "";
  const offOfficial = (txt, official) => txt === official ? "" : `<p><span class="local-rule">Règle locale LMBV</span> Le format de cette étape, réglé dans les Modalités, diffère du format officiel FIVB indiqué ci-dessus.</p>`;
  return `<article class="reglement">
    <div class="card lede">
      <h2>Règlement &amp; charte</h2>
      <p>Cette page reprend les documents de la Ligue Martiniquaise de Volleyball (LMVB) pour le championnat de beach-volley, saison 2026–2027. Ce sont les règles qui s'appliquent ici en premier.</p>
      <p>Les points d'arbitrage et de jeu non détaillés dans ces documents sont complétés par les <b>Règles officielles de Beach Volleyball de la FIVB, édition 2025–2028</b> (approuvées par le 39<sup>e</sup> Congrès mondial FIVB de 2024, applicables depuis le 1<sup>er</sup> janvier 2025), auxquelles se réfère aussi la FFVolley. Rien n'a été inventé : quand une règle locale s'écarte du texte officiel, elle est signalée par <span class="local-rule">Règle locale LMBV</span>.</p>
      <nav class="reg-nav" aria-label="Dans cette page">
        <a href="#reg-interieur">Règlement intérieur</a>
        <a href="#reg-arbitrage">Arbitrage</a>
        <a href="#reg-format">Système de jeu</a>
        <a href="#reg-charte">Charte &amp; bonnes pratiques</a>
      </nav>
    </div>

    ${hasDoc ? `<div class="card reg-now" id="reg-format-actuel">
      <h2>Format de cette étape</h2>
      <p class="muted small">Valeurs actuellement enregistrées dans les modalités du tournoi, pour le tableau ${esc(C.divLabel(ui.div))}. Elles s'appliquent aux scores, aux poules, au tableau et au direct.</p>
      <dl>
        <dt>Poules</dt><dd>${esc(nowPool)}</dd>
        <dt>Tableau</dt><dd>${esc(nowBr)}</dd>
        <dt>Finales</dt><dd>${esc(nowFi)}</dd>
      </dl>
      ${offOfficial(nowPool + nowBr + nowFi, fivb + fivb + fivb) || (nowPool.includes("2 sets gagnants de 21") && nowBr.includes("2 sets gagnants de 21") && nowFi.includes("2 sets gagnants de 21") ? `<p class="muted small">Ce format correspond au format officiel FIVB (deux sets gagnants de 21, set décisif à 15, écart de 2 points).</p>` : `<p><span class="local-rule">Règle locale LMBV</span> Le format officiel FIVB est : ${esc(fivb)} Si les valeurs ci-dessus sont différentes, c'est le format de cette étape qui prime, tel que réglé par l'organisation.</p>`)}
    </div>` : `<div class="card reg-now" id="reg-format-actuel">
      <h2>Format des matchs</h2>
      <p>Le format officiel FIVB est : ${esc(fivb)} À chaque étape, l'organisation peut l'ajuster dans les Modalités (par exemple un set de 15 ou de 21 selon le timing). Sur le direct d'un tournoi en cours, le format réellement utilisé est indiqué.</p>
    </div>`}

    <div class="card reg-card" id="reg-interieur">
      <h2>Règlement intérieur</h2>
      <p class="muted small">Source : Règlement général du championnat de beach-volley de la LMVB, et Règlement annuel des épreuves, saison 2026/2027.</p>

      <h3>Généralités et catégories</h3>
      <p>Il est institué un Championnat Régional de Beach Volley-ball masculin et féminin, organisé par la Ligue Martiniquaise de Volleyball (LMVB) de septembre à juin. Il permet de décerner les titres de Champion Régional de Beach Volley masculin et féminin. La LMVB définit chaque année les catégories en compétition pour lesquelles un titre est décerné.</p>
      <p>La compétition est ouverte à tous les licenciés de beach-volley réglementairement inscrits à la Fédération Française de Volley-ball, et aux jeunes réglementairement surclassés si besoin (surclassement identique à celui du volley-ball). Les championnats sont destinés aux catégories M15, M18, M21 et Senior. La licence « Compétition Beach Volley » est obligatoire.</p>

      <h3>Composition des équipes</h3>
      <p>Les équipes de 2 joueurs évoluant ensemble sur le terrain sont formées librement, en respectant les genres masculin / féminin. Les deux joueurs n'ont pas l'obligation d'être licenciés dans un même club. S'ils souhaitent participer à un tournoi organisé par la FFVB en France, il est conseillé qu'ils soient inscrits dans le même club.</p>
      <p>Une équipe qui se présente à l'appel de l'arbitre avec moins de deux joueurs est considérée comme incomplète et est déclarée forfait.</p>

      <h3>Inscriptions, retraits et modifications</h3>
      <p>Les inscriptions des paires se font pour chaque journée dans le délai défini au préalable par la commission beach-volley, communiqué par voie de presse ou par tout autre moyen (réseaux sociaux) à disposition de la LMVB.</p>
      <p>Droits d'inscription : <b>10&nbsp;€ par joueur</b>, soit <b>20&nbsp;€ par équipe</b>. La charte 2026–2027 ajoute une garantie récupérable (voir plus bas) : le total demandé à l'inscription en ligne est alors de 25&nbsp;€ par équipe.</p>
      <ul>
        <li>Les désinscriptions sont possibles sans justification avant la date limite d'inscription.</li>
        <li>Toute désinscription après la clôture ne peut se faire sans autorisation préalable de l'instance fédérale administrant le tournoi, et sans le règlement des frais de pénalités prévus au chapitre « sanctions et amendes ».</li>
        <li>Les modifications d'équipe sont possibles sans pénalités jusqu'à la date de clôture des inscriptions. Si un joueur apparaît dans plusieurs équipes inscrites au même tournoi, c'est la dernière équipe inscrite qui est retenue.</li>
        <li>Après le délai prévu, pour une étape du championnat (hors play-off), une modification d'équipe doit être proposée et validée par la commission beach-volley.</li>
        <li>Une modification après la date limite d'inscription, sans raison médicale, doit être justifiée au mieux et validée par la commission. Elle entraîne des frais de pénalités. En cas d'acceptation et de règlement des droits, l'équipe est replacée dans le tableau selon le nombre de points de la paire reconstituée, sans pouvoir être mieux classée que l'équipe constituée à l'origine.</li>
        <li>Une équipe inscrite qui ne se présente pas à un tournoi, ou se désistant du Championnat de France Beach Volley Séries en cours de compétition, peut être soumise aux sanctions du chapitre « sanctions et amendes ».</li>
        <li>Tout joueur qui se désiste sans justificatif valable après la date de clôture des inscriptions n'est pas remboursé de ses frais de participation.</li>
      </ul>

      <h3>Forfaits</h3>
      <p>Une équipe perd la rencontre par forfait quand :</p>
      <ol>
        <li>elle a fait participer à la rencontre un licencié suspendu ;</li>
        <li>un des membres est disqualifié, expulsé du tournoi… ;</li>
        <li>un des membres est médicalement inapte à jouer avant le début de la rencontre ;</li>
        <li>elle refuse de jouer à l'appel de l'arbitre.</li>
      </ol>
      <p>Selon le règlement général LMVB, la perte d'un match par forfait correspond à un forfait général de tournoi : est considérée forfait général l'équipe qui perd une rencontre dans le même tournoi dans les conditions prévues ci-dessus.</p>

      <h3>Sanctions</h3>
      <ul>
        <li>Toute contestation doit être signifiée aux membres de la commission beach, sous peine de perte de match.</li>
        <li>Tout comportement agressif ou injurieux est sanctionné par l'interdiction de participer aux tournois de beach.</li>
        <li>Le règlement renvoie aussi au « droit et amendes RGF » pour les montants, qui ne sont pas détaillés dans ce document.</li>
      </ul>

      <h3>Récompenses</h3>
      <p>La LMVB attribue des récompenses aux trois premières équipes de chaque tournoi, masculin et féminin. Le règlement annuel précise que, pour chaque étape, on avisera comment répartir une dotation financière s'il peut y en avoir une, et que les gains des lauréats leur sont reversés par la LMVB à l'issue de chaque étape. Le principe du prize money pour 2026–2027 est décrit dans la charte ci-dessous.</p>

      <h3>Calendrier 2026/2027</h3>
      <p>La compétition est organisée sous forme de tournois. Conformément au RPE_BVS, le championnat de Martinique peut varier en fonction des journées, « de la Série 3 à la Série 2 250 ? » (formulation du document annuel, non précisée davantage). Les dates retenues sont données sous réserve de modification, telles qu'écrites dans le règlement annuel :</p>
      <ul>
        <li>Journée 1 : 26 septembre</li>
        <li>Journée 2 : 10/18/26</li>
        <li>Journée 3 : 11/21/26</li>
        <li>Journée 4 : dimanche 13 décembre 2026 <span class="muted">(le règlement annuel indiquait « 12 décembre », sous réserve de modification)</span></li>
        <li>Journée 5 : 01/09/27</li>
        <li>Journée 6 : 02/27/27</li>
        <li>Journée 7 : 03/21/27</li>
        <li>Journée 8 : 18 avril 2027</li>
        <li>Journée 9 : 08 mai 2027</li>
        <li>Play-off du championnat de beach-volley Martinique : 06/05/27</li>
      </ul>

      <h3>Points au classement par paire</h3>
      <div class="tscroll"><table class="rank"><thead><tr><th>Rang</th><th class="n">Points</th></tr></thead><tbody>
        <tr><td>1</td><td class="n">150</td></tr><tr><td>2</td><td class="n">135</td></tr><tr><td>3</td><td class="n">120</td></tr>
        <tr><td>4</td><td class="n">105</td></tr><tr><td>5 et 6</td><td class="n">90</td></tr><tr><td>7 et 8</td><td class="n">75</td></tr>
        <tr><td>9 à 12</td><td class="n">60</td></tr><tr><td>13 et 14</td><td class="n">45</td></tr>
        <tr><td>15 et 16</td><td class="n">30</td></tr><tr><td>17 à 20</td><td class="n">15</td></tr>
        <tr><td>21 et +</td><td class="n">0</td></tr>
      </tbody></table></div>

      <h3>Play-offs</h3>
      <p>Pour être éligible à la qualification aux play-offs du Championnat de Martinique de Beach Volley, chaque joueur doit être titulaire d'une licence Outdoor souscrite auprès d'un club affilié à la LMVB. À la fin de la saison, la LMVB sélectionne pour les play-offs les équipes composées de joueurs licenciés beach-volley. Ces équipes doivent avoir participé ensemble à au moins deux étapes du championnat et avoir accumulé le plus de points au classement.</p>
      <p>En cas de blessure d'un des joueurs, l'autre peut faire appel à un joueur avec lequel il a joué au moins deux fois et ayant cumulé assez de points durant la saison.</p>
      <p>Le nombre d'équipes aux play-offs est déterminé selon le nombre d'équipes régulières participant aux étapes : les 8 premières paires sont qualifiées pour les play-offs de la saison 2026/2027. La commission communiquera sa décision quant au nombre d'équipes sélectionnées lors de la 7<sup>e</sup> journée du championnat.</p>
    </div>

    <div class="card reg-card" id="reg-arbitrage">
      <h2>Arbitrage</h2>
      <h3>Organisation sur les étapes LMVB</h3>
      <p>Le principe est l'auto-arbitrage ou l'arbitrage par une tierce équipe. Seule la finale est dirigée par un arbitre. La compétition peut être placée sous la responsabilité d'un juge-arbitre désigné par la LMVB. Seul l'arbitre est décisionnaire sur le terrain.</p>
      <p><span class="local-rule">Règle locale LMBV</span> Les règles du jeu appliquées sont celles de la FIVB, <b>sauf pour le coaching</b> : le coaching est autorisé lors des temps morts. (En compétitions mondiales et officielles FIVB, les joueurs n'ont pas le droit de recevoir une aide extérieure ou du coaching pendant un match, hors exceptions prévues par la FIVB pour certaines compétitions d'âge ou phases de coupe continentale.)</p>
      <p><span class="local-rule">Règle locale LMBV</span> Toute contestation doit aussi être signifiée aux membres de la commission beach, sous peine de perte de match.</p>

      <h3>Tenues</h3>
      <p>Les équipes doivent se présenter en tenues réglementaires uniformes (au plus tard à la dernière étape). Rappel du règlement LMVB : l'équipement d'un joueur se compose d'un short ou d'un maillot de bain et d'un tee-shirt ou d'une brassière de même type et couleur. Les maillots doivent être numérotés 1 et 2. Le numéro doit être placé sur la poitrine (8&nbsp;cm × 6&nbsp;cm), de couleur contrastée avec celle des maillots. Brassières comme débardeurs peuvent être remplacés par de simples T-shirts.</p>
      <p class="muted small">Les règles FIVB 2025–2028 précisent en outre que les joueurs jouent pieds nus, sauf autorisation des arbitres, et qu'un maillot de corps ou une brassière est facultatif sauf si le règlement du tournoi l'exige, ce que fait ici le règlement LMVB.</p>

      <h3>Compléments officiels (FIVB 2025–2028 / FFVolley)</h3>
      <p>Ces points ne sont pas détaillés dans les documents LMVB ; ils viennent des règles officielles FIVB, auxquelles le règlement local se réfère.</p>
      <h4>Capitaine et contestations pendant le match</h4>
      <p>Un des deux joueurs est capitaine. Pendant le match, seul le capitaine peut parler aux arbitres, lorsque le ballon est hors jeu : pour demander une explication sur l'application des règles (s'il n'est pas satisfait, il informe immédiatement le 1<sup>er</sup> arbitre de son intention de porter réclamation) ; pour demander l'autorisation de changer de tenue, de vérifier le numéro du serveur, le filet, le ballon, la surface, ou de réaligner une ligne ; pour demander des temps morts. En fin de match, le capitaine signe la feuille de match. S'il a demandé un protocole de réclamation non résolu sur le moment, il peut le confirmer par une réclamation écrite sur la feuille de match.</p>
      <p>Les participants doivent accepter avec esprit sportif les décisions des arbitres, sans les discuter. En cas de doute, des éclaircissements ne peuvent être demandés que via le capitaine.</p>

      <h4>Temps morts</h4>
      <p>Chaque équipe a droit à un temps mort de 30 secondes par set, demandé par le capitaine, ballon hors jeu, avant le coup de sifflet de service. Dans les compétitions FIVB mondiales et officielles, un temps mort technique de 30 secondes est aussi appliqué automatiquement dans les sets 1 et 2 lorsque la somme des points des deux équipes atteint 21 ; il n'y a pas de temps mort technique dans le set décisif. Sur une étape LMVB en auto-arbitrage, l'organisation peut préciser si ce temps mort technique est retenu.</p>

      <h4>Temps mort médical</h4>
      <p>Selon le règlement annuel LMVB : un temps mort médical de 5 minutes est autorisé, à raison de <b>1 par joueur et par tournoi</b>. À l'issue des 5 minutes, la paire doit être en capacité de reprendre le match, sinon l'équipe est déclarée forfait. <span class="local-rule">Règle locale LMBV</span> La limitation à un temps médical par joueur et par tournoi, et le forfait de l'équipe si la paire ne peut reprendre, sont précisées par le règlement annuel LMVB.</p>
      <p>Les règles FIVB 2025–2028 prévoient un temps de récupération de cinq minutes maximum en cas de blessure ou de maladie. Si le joueur n'a pas récupéré à l'expiration de ce délai, son équipe est déclarée incomplète. En cas d'accident grave pendant un échange, l'arbitre interrompt le jeu, le personnel médical peut entrer, et l'échange est ensuite rejoué.</p>

      <h4>Changements de côté</h4>
      <p>Les équipes changent de camp tous les 7 points dans les sets 1 et 2, et tous les 5 points dans le set décisif (set 3). Le changement est immédiat, sans retard. S'il n'est pas fait à temps, il est effectué dès que l'oubli est remarqué ; le score reste le même. L'intervalle entre les sets dure une minute.</p>

      <h4>Service</h4>
      <p>L'ordre au service, fixé après le tirage au sort, est maintenu pendant tout le set. Quand l'équipe en réception gagne le droit de servir, ses joueurs « tournent ». Un service dans le mauvais ordre donne un point et le service à l'adversaire. Le serveur doit frapper le ballon dans les 5 secondes après le coup de sifflet d'engagement. Un service avant le sifflet est annulé et recommencé. Si le ballon, après avoir été lancé ou lâché, retombe sans avoir été touché ou attrapé, cela compte comme un service ; aucune autre tentative n'est accordée. Il est interdit de faire écran : un partenaire ne doit pas empêcher les adversaires de voir à la fois la frappe de service et la trajectoire du ballon. Il est interdit de lever les mains au-dessus de la tête pendant le service, jusqu'à ce que la balle ait franchi le filet.</p>

      <h4>Fautes de jeu (rappel)</h4>
      <ul>
        <li>Chaque équipe a droit à trois touches maximum pour renvoyer le ballon ; une quatrième touche est une faute. Le contre compte comme une touche d'équipe (il reste alors deux touches). Contrer le service adverse est interdit.</li>
        <li>Un joueur ne peut pas toucher le ballon deux fois de suite, sauf exceptions (notamment au contre, ou lors de la première touche d'équipe si ce n'est pas une touche haute aux doigts, contacts dans une même action).</li>
        <li>Le ballon ne doit pas être tenu ni lancé. Toute balle envoyée chez l'adversaire doit être frappée.</li>
        <li>Il n'y a pas de positions imposées sur le terrain, seul l'ordre au service doit être respecté. Les deux membres de l'équipe doivent toujours être en jeu.</li>
        <li>Le terrain mesure 8 × 16 m. Hauteur du filet : 2,43 m (hommes) et 2,24 m (femmes), avec des hauteurs adaptées selon les catégories d'âge prévues par la FIVB.</li>
      </ul>
      <p>Les comportements incorrects peuvent donner lieu, selon l'échelle FIVB, à un avertissement (verbal puis carton jaune), une pénalisation (carton rouge), une expulsion ou une disqualification.</p>
    </div>

    <div class="card reg-card" id="reg-format">
      <h2>Système de jeu / format</h2>
      <p>Les règles du jeu appliquées sont celles définies par le règlement de beach-volley de la FIVB, sous réserve des précisions locales (coaching, format d'étape, arbitrage).</p>
      <p>La compétition se déroule sous forme de journées, principalement le week-end. Le schéma peut être différent pour le tournoi masculin et le tournoi féminin, selon le nombre de participants. Les tournois se déroulent généralement avec une phase de poule, puis soit une élimination directe, soit une double élimination. Toute formule sportive doit être validée au préalable par le Directeur de compétition.</p>
      <p>Phases de poule : la formule est définie selon le nombre d'inscriptions et les possibilités du site d'accueil. Phases finales : la formule complète est définie la veille de l'étape, transmise aux joueurs le matin du débriefing, et validée par la commission. La marque est en continu (RPS). Le comité d'organisation se réserve le droit de modifier la formule initialement établie en cas de fortes pluies ou de manque de temps.</p>
      <h3>Format officiel FIVB (référence)</h3>
      <p>${esc(fivb)} Marque continue : si l'équipe au service gagne l'échange, elle marque un point et continue de servir ; si l'équipe en réception gagne l'échange, elle marque un point et obtient le service.</p>
      <p>Voir plus haut le format retenu pour <b>cette étape</b>.</p>
      <h3>Déroulement type d'une journée</h3>
      <ul>
        <li>Arrivée 8 h.</li>
        <li>Briefing : annonce de la formule et de la constitution des poules.</li>
        <li>Montage des terrains et matchs de poule : il n'y a pas de terrain attribué à chaque poule pour le montage, tout le monde participe partout. Un membre de l'organisation supervise le montage pour assurer le respect des normes de la discipline.</li>
        <li>Remontée des résultats de poule à 13 h au plus tard.</li>
        <li>Début des finalités à 13 h 30.</li>
      </ul>
    </div>

    <div class="card reg-card" id="reg-charte">
      <h2>Charte et bonnes pratiques</h2>
      <p class="muted small">Source : Charte du beach-volley en Martinique : Évolution du fonctionnement des étapes, saison 2026–2027.</p>
      <p>Afin de poursuivre le développement du beach-volley en Martinique et de proposer un circuit plus attractif, compétitif et structuré, plusieurs évolutions sont mises en place cette saison.</p>

      <h3>Montant de l'inscription et prize money</h3>
      <p>Le montant de la participation aux étapes passe de 5&nbsp;€ à <b>10&nbsp;€ par joueur</b>. Cette augmentation a pour objectif de permettre un prize money directement lié au nombre de participants dans chaque genre. Pour chaque étape, une partie des recettes d'inscription y est consacrée. Le montant est calculé selon le nombre de participants dans chaque genre, afin que la récompense soit proportionnée à la participation réelle.</p>
      <p>Cela permet de récompenser les bonnes performances tout au long de l'année, et non uniquement au cours d'une seule étape. Un plafond de prize money est fixé pour les étapes classiques. Lorsque les recettes dépassent le montant nécessaire pour atteindre ce plafond, les sommes restantes sont conservées afin d'augmenter le prize money des play-offs de fin de saison, qui bénéficient ainsi d'une enveloppe supérieure à celle des étapes classiques.</p>

      <h3>Inscriptions exclusivement en ligne</h3>
      <p><span class="local-rule">Règle locale LMBV</span> Lors de cette saison, aucune inscription ne pourra être effectuée directement sur place le jour du tournoi. Toutes les inscriptions devront obligatoirement être réalisées via HelloAsso. Les inscriptions sont clôturées <b>le mercredi précédant le tournoi</b>.</p>
      <p>Cette organisation permet à un collectif organisationnel réduit d'anticiper le nombre d'équipes, de préparer les poules et les tableaux à l'avance, et d'améliorer l'organisation générale de la journée.</p>

      <h3>Garantie de 5&nbsp;€ par équipe</h3>
      <p>Afin d'améliorer l'organisation et d'encourager la participation de tous à la mise en place et au rangement des terrains, une garantie de 5&nbsp;€ par équipe est ajoutée lors de l'inscription sur HelloAsso.</p>
      <div class="tscroll"><table class="rank"><thead><tr><th>Participation</th><th>Garantie</th><th>Total / équipe</th></tr></thead>
      <tbody><tr><td>20&nbsp;€ (10&nbsp;€ par joueur)</td><td>5&nbsp;€, récupérables</td><td><b>25&nbsp;€</b></td></tr></tbody></table></div>
      <p>Les 5&nbsp;€ de garantie sont intégralement rendus en espèces à la fin de la journée, sous réserve que l'équipe ait respecté l'ensemble des engagements suivants :</p>
      <ol>
        <li><b>Arrivée et émargement.</b> Les deux joueurs de l'équipe doivent être présents à l'heure communiquée par l'organisation et avoir émargé avant l'heure limite indiquée.</li>
        <li><b>Participation à la mise en place.</b> Les deux joueurs doivent avoir correctement participé à la mise en place des terrains qui leur auront été attribués par l'organisation.</li>
        <li><b>Participation au démontage.</b> Les joueurs doivent également avoir correctement démonté le ou les terrains qui leur auront été attribués à la fin de leur utilisation.</li>
      </ol>
      <p><b>Retard :</b> si l'un des deux joueurs n'a pas émargé avant l'heure limite, la garantie de 5&nbsp;€ de l'équipe ne sera pas restituée. La garantie est collective et indivisible.</p>
      <p>Le démontage des terrains est organisé en fonction des besoins de la compétition et de l'utilisation des installations. Au cours de la journée, une même équipe peut être amenée à jouer plusieurs fois sur un terrain qui, ensuite, ne sera plus nécessaire. Dans ce cas, l'organisation pourra demander à cette équipe de procéder au démontage du terrain concerné. Le fait qu'une équipe doive encore jouer un ou plusieurs matchs sur d'autres terrains ne la dispense pas de cette responsabilité. Si plusieurs terrains lui ont été attribués à démonter, elle devra tous les démonter, même si elle doit ensuite continuer à jouer ailleurs. Les deux joueurs restent responsables du démontage de l'ensemble des terrains qui leur auront été attribués, jusqu'à la fin de la journée.</p>
      <p>Une traçabilité des demandes de démontage est mise en place (équipe, terrain, heure de la demande, réalisation) afin de vérifier objectivement, en fin de journée, que chaque équipe a réalisé les tâches qui lui ont été confiées. La restitution de la garantie repose sur les éléments d'émargement et de suivi établis par l'organisation. En cas de non-respect de l'une des conditions, la garantie de 5&nbsp;€ pourra ne pas être restituée.</p>
      <p>Le bon déroulement d'une étape repose sur l'implication de l'ensemble des participants. La garantie de 5&nbsp;€ n'a pas vocation à constituer un coût supplémentaire pour les joueurs respectant leurs engagements : elle est entièrement récupérable en fin de journée.</p>
    </div>

    <div class="card sources" id="reg-sources">
      <h2>Sources</h2>
      <ul>
        <li><b>Charte du beach-volley en Martinique</b> : Évolution du fonctionnement des étapes, saison 2026–2027 (document LMBV / organisation locale).</li>
        <li><b>Règlement général du championnat de beach-volley</b> et <b>Règlement annuel des épreuves de beach-volley</b>, saison 2026/2027 (LMVB).</li>
        <li><b>FIVB, Official Beach Volleyball Rules 2025–2028</b> (édition courante, approuvée par le 39<sup>e</sup> Congrès mondial FIVB 2024, à appliquer depuis le 1<sup>er</sup> janvier 2025). Page officielle : <a href="https://www.fivb.com/beach-volleyball/the-game/official-rules-of-the-games/" target="_blank" rel="noopener">fivb.com, Official Rules of the Games</a>. PDF anglais : <a href="https://www.fivb.com/wp-content/uploads/2025/02/FIVB-BeachVolleyball_Rules2025_2028-EN-v01.pdf" target="_blank" rel="noopener">FIVB-BeachVolleyball_Rules2025_2028-EN-v01.pdf</a>.</li>
        <li><b>Version française</b> des mêmes règles, publiée pour le circuit français : <a href="https://www.ffvbbeach.org/ffvbapp/webcca/FIVB-BeachVolleyball_Rules_2025-2028-FR-v1.pdf" target="_blank" rel="noopener">Règles officielles de Beach Volleyball 2025–2028 (FR)</a>. La FFVolley les référence également dans ses <a href="https://extranet.ffvb.org/documents-ffvb/arbitrage/" target="_blank" rel="noopener">documents d'arbitrage</a> (« FIVB, Règles Officielles Beach Volley 2025-2028 ») et sur la page <a href="https://ffvolley.org/310-37-1-Le-Beach-Volley" target="_blank" rel="noopener">Le Beach Volley, ffvolley.org</a>.</li>
      </ul>
    </div>
  </article>`;
}


function scoredResults() {
  return ui.statsDoc ? Stats.resultsFromDoc(ui.statsDoc) : [];
}
function renderStatsPage() {
  if (!sectionOn("stats") && !site.asOrganiser) return playerChrome("Statistiques", "stats") + hiddenSection("Statistiques");
  const div = ui.div === "F" || ui.div === "M" ? ui.div : "F";
  const q = (ui.statsQ || "").trim();
  const people = Stats.peopleOf(div).filter((p) => {
    if (!q) return true;
    const blob = [p.given, p.family, p.official, ...(p.officials || [])].join(" ");
    return Stats.fold(blob).includes(Stats.fold(q));
  });
  const results = scoredResults();
  const pairLive = results.length ? Stats.pairStatsFromResults(results, div) : [];
  const list = people.map((p) => {
    const gen = (p.general || [])[0];
    const places = [1, 2, 3].map((n) => {
      const rows = p.etapes[n];
      return rows && rows[0] ? rows[0].place : "-";
    }).join(" · ");
    const tot = gen && gen.total && gen.total.label ? gen.total.label : "";
    return `<a href="/joueur/${esc(p.id)}"><span><b>${esc(Stats.displayFirstLast(p))}</b><br><span class="muted small">${esc(Stats.displayOfficial(p))} · ${esc(places)}${tot ? " · " + esc(tot) + " pts" : ""}</span></span><span class="chev">›</span></a>`;
  }).join("");
  const liveBlock = pairLive.length ? `<div class="card"><h2>Paires : scores saisis (étape en cours)</h2>
    <p class="muted small">Uniquement à partir des scores saisis.</p>
    <div class="tscroll"><table class="big"><thead><tr><th>Paire</th><th class="n">J</th><th class="n">G</th><th class="n">P</th><th class="n">Sets</th><th class="n">Pts +/−</th></tr></thead>
    <tbody>${pairLive.map((s) => `<tr><td>${esc(s.name)}</td><td class="n">${s.played}</td><td class="n">${s.wins}</td><td class="n">${s.losses}</td><td class="n">${s.sw}–${s.sl}</td><td class="n">${s.pf}–${s.pa}</td></tr>`).join("")}</tbody></table></div></div>`
    : `<div class="card"><h2>Victoires, sets et face-à-face</h2><p class="muted">Ils apparaîtront quand les scores d'une étape seront publiés. Pour les étapes 1 à 3, seul le palmarès officiel (place et points) est disponible.</p></div>`;
  let h2hBlock = "";
  if (pairLive.length >= 2) {
    const a = ui.h2hA || pairLive[0].id;
    const b = ui.h2hB || (pairLive[1] && pairLive[1].id) || "";
    const opts = pairLive.map((s) => `<option value="${esc(s.id)}" ${s.id === a || s.id === b ? "" : ""}>${esc(s.name)}</option>`).join("");
    const selA = pairLive.map((s) => `<option value="${esc(s.id)}" ${s.id === a ? "selected" : ""}>${esc(s.name)}</option>`).join("");
    const selB = pairLive.map((s) => `<option value="${esc(s.id)}" ${s.id === b ? "selected" : ""}>${esc(s.name)}</option>`).join("");
    const h = (a && b && a !== b) ? Stats.headToHead(results, a, b) : null;
    h2hBlock = `<div class="card"><h2>Face-à-face</h2>
      <div class="two"><div><label class="f">Paire A</label><select data-ch="h2h-a">${selA}</select></div>
      <div><label class="f">Paire B</label><select data-ch="h2h-b">${selB}</select></div></div>
      ${h && h.played ? `<p class="mt"><b>${h.wins}–${h.losses}</b> pour la paire A (${h.played} rencontre${h.played > 1 ? "s" : ""}), sets ${h.sw}–${h.sl}, points ${h.pf}–${h.pa}.</p>
        <ul class="muted small">${h.meetings.map((m) => `<li>${esc(m.phase)} · ${esc(m.score || "")} · ${m.won ? "victoire" : "défaite"}</li>`).join("")}</ul>`
        : `<p class="muted mt">Aucun match saisi entre ces deux paires pour l'instant.</p>`}
    </div>`;
  }
  return `${playerChrome("Statistiques", "stats", "Championnat de Martinique · palmarès officiel")}
  <main class="wrap">
    <div class="div-switch" role="tablist"><button type="button" data-act="cdiv" data-v="F" class="${div === "F" ? "on" : ""}">Féminin</button>
      <button type="button" data-act="cdiv" data-v="M" class="${div === "M" ? "on" : ""}">Masculin</button></div>
    <div class="card">
      <h2>Joueuses et joueurs</h2>
      <p class="muted small">Palmarès officiel (places et points). Les tableaux restent en NOM + prénom.</p>
      <input type="search" data-ch="stats-q" placeholder="Rechercher un nom ou un prénom" value="${esc(q)}" autocomplete="off">
      <div class="st-list tlist mt">${list || `<p class="muted">Aucune personne trouvée.</p>`}</div>
    </div>
    ${liveBlock}
    ${h2hBlock}
  </main>`;
}
function renderFichePage() {
  if (!sectionOn("stats") && !site.asOrganiser) return playerChrome("Fiche", "stats") + hiddenSection("Statistiques");
  const p = Stats.getPlayer(ui.ficheId);
  if (!p) return playerChrome("Fiche", "stats") + `<main class="wrap"><div class="card"><p>Fiche introuvable.</p><p><a class="b sec" href="/stats">Retour aux statistiques</a></p></div></main>`;
  const ini = ((p.given || "?")[0] + (p.family || "?")[0]).toUpperCase();
  const rows = [1, 2, 3].map((n) => {
    const list = p.etapes[n] || [];
    if (!list.length) return `<tr><td>Étape ${n}</td><td class="muted">n'a pas joué (ou pas au classement officiel)</td><td></td><td></td></tr>`;
    return list.map((r) => `<tr><td>Étape ${n}${r.dateLabel ? `<br><span class="muted small">${esc(r.dateLabel)}</span>` : ""}</td><td>${esc(r.place)}</td><td class="n">${esc(r.points.label)}</td><td>${esc(r.partnerOfficial || "-")}</td></tr>`).join("");
  }).join("");
  const gens = (p.general || []).map((g) => `<p><b>${esc(g.place)}</b> au général avec ${esc(g.partnerOfficial)} · ${esc(g.total && g.total.label || "")} pts
    <span class="muted small">(${[g.ev[0], g.ev[1], g.ev[2]].map((e, i) => `ét. ${i + 1} : ${e.label}`).join(" · ")})</span></p>`).join("") || `<p class="muted">Pas de ligne au classement général officiel actuel.</p>`;
  const evPts = (p.general && p.general[0] && p.general[0].ev) || [];
  const maxp = Math.max(0, ...evPts.map((e) => e.value || 0), 1);
  const evo = evPts.length ? `<div class="evo" aria-hidden="true">${evPts.map((e, i) => `<i style="height:${8 + Math.round(((e.value || 0) / maxp) * 40)}px" title="Étape ${i + 1} : ${esc(e.label)}"></i>`).join("")}</div>
    <p class="muted small">Points officiels, étapes 1 à 3.</p>` : "";
  const partners = [...new Map(p.partnerships.map((x) => [x.partnerOfficial + ":" + x.etape, x])).values()];
  const partList = partners.length ? `<ul>${partners.map((x) => `<li>Étape ${x.etape} : ${esc(x.partnerOfficial)} · ${esc(x.place)} · ${esc(x.points.label)} pts</li>`).join("")}</ul>` : `<p class="muted">Pas de partenaire porté sur un classement officiel.</p>`;
  return `${playerChrome(Stats.displayFirstLast(p), "stats", "Fiche joueur · " + (p.div === "F" ? "Féminin" : "Masculin"))}
  <main class="wrap">
    <p class="muted small" style="margin-top:0"><a href="/stats/${p.div}">← Statistiques</a></p>
    <div class="card">
      <div class="fiche-top">
        <div class="fiche-ava" aria-hidden="true"><span class="ini">${esc(ini)}</span></div>
        <div>
          <h2 style="margin:0">${esc(Stats.displayFirstLast(p))}</h2>
          <p class="muted" style="margin:.2rem 0 0">Sur les classements officiels : ${esc(Stats.displayOfficial(p))}</p>
        </div>
      </div>
    </div>
    <div class="card"><h2>Palmarès par étape</h2>
      <div class="tscroll"><table class="big"><thead><tr><th>Étape</th><th>Place</th><th class="n">Points</th><th>Partenaire</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3>Classement général</h3>${gens}${evo}
    </div>
    <div class="card"><h2>Partenaires</h2>${partList}</div>
  </main>`;
}
function renderPlanningCard() {
  if (readOnly || !doc) return "";
  const plan = Estime.planningOf(doc);
  const start = Estime.fmtMin(plan.start);
  const finals = Estime.fmtMin(plan.finals);
  const poolStart = plan.poolStart != null ? Estime.fmtMin(plan.poolStart) : "";
  const rowsFor = (div) => {
    const waves = Estime.autoWaves(doc, div);
    const lines = [];
    waves.forEach((w) => (w.ids || []).forEach((id) => {
      const p = Estime.plannedOfMatch(doc, div, id);
      const note = p.unwritten && p.source !== "orga" ? "pas d'horaire sur la feuille" : (p.source === "louis" ? "feuille de Louis" : p.source === "orga" ? "saisi" : p.source === "auto" ? "recalculé" : "");
      lines.push(`<tr><td>${div === "F" ? "F" : "H"} M${id}</td><td><input class="num" style="width:5.4rem" data-ch="plan-match" data-div="${div}" data-id="${id}" value="${esc(p.min != null ? Estime.fmtMin(p.min) : "")}" placeholder="hh:mm" aria-label="Horaire ${div} M${id}"></td><td class="muted small">${esc(note)}</td></tr>`);
    }));
    return lines.join("");
  };
  return `<div class="card" id="horaires-plan">
    <h2>Horaires prévus</h2>
    <p class="muted small">Base : feuilles de Louis (11H30, vagues de 30 min, finales à 16h). Modifiable la veille ou le jour J. Le calcul tient compte des équipes et des terrains ; le direct part de ce plan, puis de l'avancement réel. Demies féminines : pas d'horaire écrit, ne les remplis que si tu les fixes.</p>
    <div class="two">
      <div><label class="f">Début du tableau</label><input type="time" data-ch="plan-start" value="${esc(start)}"></div>
      <div><label class="f">Durée prévue d'un match (min)</label><input class="num" type="number" min="10" max="90" data-ch="plan-dur" value="${plan.durationMin}"></div>
    </div>
    <div class="two">
      <div><label class="f">Finales (défaut 16:00)</label><input type="time" data-ch="plan-finals" value="${esc(finals)}"></div>
      <div><label class="f">Début des poules (facultatif)</label><input type="time" data-ch="plan-pool" value="${esc(poolStart)}" placeholder=""></div>
    </div>
    <label class="check mt"><input type="checkbox" data-ch="plan-auto" ${plan.auto ? "checked" : ""}> Recalculer automatiquement selon le nombre d'équipes et les terrains</label>
    <div class="row mt"><button type="button" class="b sec" data-act="plan-recompute">Recalculer les horaires</button><button type="button" class="b sec" data-act="print" data-v="horaires">Imprimer les horaires</button></div>
    <div class="tscroll mt"><table class="plan-table"><thead><tr><th>Match</th><th>Prévu</th><th></th></tr></thead><tbody>${rowsFor("F")}${rowsFor("M")}</tbody></table></div>
  </div>`;
}

function tabModalites() {
  const m = doc.meta;
  const tr = { ...C.defaultRules(m.sets), ...(m.rules || {}) };
  const md = C.effectiveRules(cur());
  const own = cur().modalites && cur().modalites.useTournament === false;
  const teams = C.teamsOf(cur());
  const order = (md.tiebreak || ["wins", "ratio", "h2h", "pf"]);
  const tbList = order.map((id, i) => {
    const opt = C.TIEBREAK_OPTS.find((o) => o.id === id);
    if (!opt) return "";
    return `<li data-tb="${id}"><span class="grow">${esc(opt.label)}</span>
      <button type="button" class="icon" data-act="tb-up" ${i === 0 ? "disabled" : ""} aria-label="Monter">↑</button>
      <button type="button" class="icon" data-act="tb-down" ${i === order.length - 1 ? "disabled" : ""} aria-label="Descendre">↓</button></li>`;
  }).join("");
  const rulesBlock = (prefix, r) => `
    <h3>Poules</h3>
    <div class="two"><div><label class="f">Points par set</label>${pointsField(prefix + "pointsPool", r.pointsPool)}</div>
    <div><label class="f">Sets gagnants</label>${winSetsField(prefix + "winSetsPool", r.winSetsPool)}</div></div>
    <h3>Tableau</h3>
    <div class="two"><div><label class="f">Points par set</label>${pointsField(prefix + "pointsBracket", r.pointsBracket)}</div>
    <div><label class="f">Sets gagnants</label>${winSetsField(prefix + "winSetsBracket", r.winSetsBracket)}</div></div>
    <h3>Finales (demi, petite finale, finale)</h3>
    <div class="two"><div><label class="f">Points par set</label>${pointsField(prefix + "pointsFinals", r.pointsFinals)}</div>
    <div><label class="f">Sets gagnants</label>${winSetsField(prefix + "winSetsFinals", r.winSetsFinals)}</div></div>
    <label class="f">Points du set décisif (si 2 sets gagnants)</label><input class="num" name="${prefix}tieBreak" type="number" min="1" max="99" value="${esc(r.tieBreak)}">
    <h3>Poules et qualifications</h3>
    <div class="two"><div><label class="f">Nombre de poules (vide = auto)</label><input class="num" name="${prefix}nPools" type="number" min="1" max="12" value="${r.nPools || ""}" placeholder="Auto"></div>
    <div><label class="f">Taille visée des poules</label><select name="${prefix}poolTarget">${[3,4,5].map((n) => `<option value="${n}" ${+r.poolTarget === n ? "selected" : ""}>${n} équipes</option>`).join("")}</select></div></div>
    <label class="f">Qualifié(e)s par poule pour le tableau (0 = tout le monde, dans l'ordre des poules)</label>
    <input class="num" name="${prefix}qualifiers" type="number" min="0" max="5" value="${esc(r.qualifiers || 0)}">
    <label class="f">Ordre des départages au classement de poule</label>
    <ol class="list tb-order" data-tb-prefix="${prefix}">${tbList}</ol>
    <input type="hidden" name="${prefix}tiebreak" value="${esc(order.join(","))}">`;
  return `<form data-form="modalites" class="modalites-panel">
  <div class="cols">
    <div class="card"><h2>Paramètres de l'étape</h2>
      <p class="muted small">Modifiable à tout moment, même après le début des matchs. Confirmation demandée s'il faut retirer une équipe ou recalculer le tableau.</p>
      <label class="f">Nom de l'étape</label><input name="name" value="${esc(m.name)}" required>
      <div class="two"><div><label class="f">Date</label><input name="date" type="date" value="${esc(m.date)}"></div>
      <div><label class="f">Lieu</label><input name="place" value="${esc(m.place)}"></div></div>
      <h3>Règles par défaut (les deux tableaux)</h3>
      ${rulesBlock("t_", tr)}
      <label class="check mt"><input type="checkbox" name="copyBoth" ${own ? "" : "checked"}> Appliquer aussi ces règles aux deux tableaux (F et M)</label>
    </div>
    <div class="card"><h2>Tableau ${esc(C.divLabel(ui.div))}</h2>
      <label class="check"><input type="checkbox" name="useTournament" ${own ? "" : "checked"} data-ch="mod-use"> Utiliser les règles de l'étape pour ce tableau</label>
      <div class="div-rules ${own ? "" : "dim"}">
        ${rulesBlock("d_", md)}
      </div>
      <h3>Équipes de ce tableau (${teams.length})</h3>
      <p class="muted small">Si une équipe se retire, enlève-la ici : le tableau se recadre, les exemptions sont réattribuées, les scores déjà joués sont conservés si les mêmes adversaires se retrouvent. Un récap te le confirmera.</p>
      ${teams.length ? `<ol class="list teams">${teams.map((tm, i) => `<li><span class="num-badge">${i + 1}</span><span class="grow">${esc(tm.name)}</span>
        <button type="button" class="icon" data-act="team-up" data-id="${tm.id}" ${i === 0 ? "disabled" : ""} aria-label="Monter">↑</button>
        <button type="button" class="icon" data-act="team-down" data-id="${tm.id}" ${i === teams.length - 1 ? "disabled" : ""} aria-label="Descendre">↓</button>
        ${ui.armed === "delteam:" + tm.id ? `<button type="button" class="icon armed" data-act="team-del" data-id="${tm.id}">Suppr.?</button>` : `<button type="button" class="icon" data-act="arm" data-v="delteam:${tm.id}" aria-label="Retirer">✕</button>`}
      </li>`).join("")}</ol>` : `<p class="muted">Aucune équipe inscrite dans ce tableau pour l'instant.</p>`}
    </div>
  </div>
  ${renderPlanningCard()}
  <div class="card mt">
    <div class="row"><button class="b" type="submit">Enregistrer les modalités</button>
      ${undoStack.length ? `<button class="b sec" type="button" data-act="undo">Annuler la dernière modification</button>` : ""}</div>
    <p class="muted small mt">Les changements s'appliquent tout de suite (poules, classements, tableau, PDF, direct). La saisie des scores suit le nouveau format.</p>
  </div>
  </form>`;
}

// ---------- Onglet Documents ----------
function tabDocs() {
  return `<div class="cols">
  <div class="card"><h2>Imprimer ou enregistrer en PDF</h2>
    <p class="muted small">Ouvre l'aperçu, puis « Enregistrer au format PDF » dans la fenêtre d'impression.</p>
    <div class="docbtns">
      <button class="b" data-act="print" data-v="pools">Feuilles de résultats par poule</button>
      <button class="b" data-act="print" data-v="ranking">Classement final et statistiques</button>
      <button class="b" data-act="print" data-v="bracket">Tableau double élimination</button>
      <button class="b sec" data-act="print" data-v="all">Tout (poules + tableau + classement)</button>
      <button class="b" data-act="print" data-v="horaires">Horaires prévus</button>
    </div></div>
  ${readOnly ? "" : `<div class="card"><h2>Lien public en direct</h2>
    <p class="muted small">Lien public (lecture seule, mise à jour automatique). ${getCode() ? "L'étape est publiée dès que tu saisis un score (ou dès l'enregistrement)." : "Enregistre d'abord le code organisateur sur l'accueil organisateur."}</p>
    <div class="live-url-box"><input readonly value="${esc(liveUrl(doc.id))}" id="livelink-in" class="mt"></div>
    <div class="row mt"><button class="b" data-act="copylive">Copier le lien</button><a class="b sec" href="${esc(liveUrl(doc.id))}" target="_blank" rel="noopener">Ouvrir</a>
      ${isDraft(doc) ? `<button class="b" type="button" data-act="live-publish">Publier en direct</button>` : `<button class="b sec" type="button" data-act="live-draft">Repasser en brouillon</button>`}
      ${armBtn("unpublish", "Retirer du direct", "Retirer cette étape du direct ?")}</div>
    </div>
  <div class="card"><h2>Copie figée (lien dans l'adresse)</h2>
    <p class="muted small">Photo des résultats au moment du lien. Après de nouveaux scores, il faut en recréer un. Utile hors ligne.</p>
    <button class="b sec" data-act="publish">Créer un lien figé</button>
    <div id="publink"></div></div>
  <div class="card"><h2>Sauvegarde</h2>
    <p class="muted small">Sauvegarde auto dans ce navigateur, et en ligne si le code est présent. Copie de secours : exporte, puis importe depuis l'accueil organisateur.</p>
    <button class="b sec" data-act="export">Exporter le fichier de l'étape</button></div>`}
  </div>`;
}

// ---------- Vues imprimables ----------
function poolSheet(p, idx) {
  const teams = C.poolTeams(cur(), p.id), matches = C.poolMatches(cur(), p.id), rank = C.rankPool(cur(), p.id);
  const L = (id) => C.LETTERS[teams.findIndex((t) => t.id === id)] || "?";
  const cat = C.divLabel(ui.div);
  return `<section class="page portrait ${ui.div === "M" ? "H" : "F"}">
    <div class="ps-head"><img src="/lmvb-logo.svg" alt=""><div><div class="ps-title">POULE ${esc(p.name)}</div><div class="ps-sub">Feuille de score et résultats</div></div></div>
    <div class="ps-bar"><span class="pill">TOURNOI ${esc(cat.toUpperCase())}</span> ${esc(doc.meta.name)} · Poule ${esc(p.name)}${p.court ? " · Terrain " + esc(p.court) : ""} · ${esc(fmtDate(doc.meta.date))}${doc.meta.place ? " · " + esc(doc.meta.place) : ""}</div>
    <h3>Noms des équipes</h3>
    <table class="ps"><thead><tr><th style="width:16mm">Équipe</th><th>Nom de l'équipe</th></tr></thead><tbody>${teams.map((t, i) => `<tr><td class="lt">${C.LETTERS[i]}</td><td><b>${esc(t.name)}</b></td></tr>`).join("")}</tbody></table>
    <h3>Matchs</h3>
    <table class="ps"><thead><tr><th>Tour / Heure</th><th>Terrain</th><th>Équipe</th><th>Score</th><th>Score</th><th>Équipe</th><th>Arbitrage</th></tr></thead><tbody>
    ${matches.map((m, i) => { const sc = C.scoreOf(m.s, m.forfeit, C.rulesOf(cur(), "pool")); const sa = (m.s || []).filter((s) => s && s[0] !== "" && s[0] != null);
      const cell = (k) => sc ? (m.forfeit ? (m.forfeit === (k ? "B" : "A") ? "forfait" : "") : sa.map((s) => s[k]).join(" / ")) : "";
      return `<tr><td class="c"><b>${i + 1}</b><br><span class="small">${esc(m.time || "")}</span></td><td class="c"><b>${esc(p.court || "")}</b></td>
      <td class="c team ${sc && sc.winner === "A" ? "w" : ""}"><b>${L(m.a)}</b><br><span class="small">${esc(C.shortName(cur(), m.a))}</span></td><td class="c score">${cell(0)}</td><td class="c score">${cell(1)}</td>
      <td class="c team ${sc && sc.winner === "B" ? "w" : ""}"><b>${L(m.b)}</b><br><span class="small">${esc(C.shortName(cur(), m.b))}</span></td><td class="c">${m.ref ? `<b>${L(m.ref)}</b><br><span class="small">${esc(C.shortName(cur(), m.ref))}</span>` : ""}</td></tr>`; }).join("")}
    </tbody></table>
    <h3>Classement final de la poule</h3>
    <table class="ps"><thead><tr><th>Équipe</th><th>V</th><th>D</th><th>Pts</th><th>PM</th><th>PE</th><th>Diff</th><th>Ratio</th><th>Rang</th></tr></thead><tbody>
    ${rank.map((r) => `<tr><td class="lt2">${L(r.id)} : ${esc(C.shortName(cur(), r.id))}</td><td class="c">${r.wins}</td><td class="c">${r.losses}</td><td class="c">${r.pts}</td><td class="c">${r.pf}</td><td class="c">${r.pa}</td><td class="c">${r.diff > 0 ? "+" : ""}${r.diff}</td><td class="c">${C.fmtRatio(r.ratio)}</td><td class="c"><b>${r.played ? r.rank : ""}</b></td></tr>`).join("")}
    </tbody></table>
    <p class="small note2">${esc(formatRules(cur(), "pool"))}. Victoire = 2 pts, défaite = 1 pt, forfait = 0. Diff = points marqués − points encaissés. Classement : victoires, puis ratio de points (marqués ÷ encaissés ; ∞ si aucun point encaissé), puis confrontation directe (RPE FFvolley, art. 43.5).</p>
    <div class="pfoot"><span>LMVB · ${esc(doc.meta.name)} · ${esc(cat)} · Poule ${esc(p.name)}</span><span>Page ${idx}</span></div>
  </section>`;
}
function rankingSheet() {
  const fr = C.finalRanking(cur()), cat = C.divLabel(ui.div);
  const pod = fr.rows.filter((r) => r.place && r.place <= 3);
  return `<section class="page portrait ${ui.div === "M" ? "H" : "F"}">
    <div class="ps-head"><img src="/lmvb-logo.svg" alt=""><div><div class="ps-title">${fr.complete ? "CLASSEMENT FINAL" : "CLASSEMENT PROVISOIRE"}</div><div class="ps-sub">${esc(doc.meta.name)}</div></div></div>
    <div class="ps-bar"><span class="pill">TOURNOI ${esc(cat.toUpperCase())}</span> ${esc(fmtDate(doc.meta.date))}${doc.meta.place ? " · " + esc(doc.meta.place) : ""}</div>
    ${pod.length ? `<div class="podline">${pod.map((r) => `<span><b>${r.place === 1 ? "1er" : r.place + "e"}</b> ${esc(r.name)}</span>`).join("")}</div>` : ""}
    ${finalTable(fr)}
    <p class="small note2">J = matchs joués · V = gagnés · D = perdus · PM = points marqués · PE = points encaissés · Diff = PM − PE · Ratio = PM ÷ PE (∞ si aucun point encaissé) · Sets = gagnés-perdus · Moy. = points marqués par match. Poules et tableau compris.</p>
    <h3>Statistiques</h3>${statsBlock(fr)}
    <h3>Parcours dans le tableau</h3>
    <table class="ps small"><tbody>${fr.rows.filter((r) => (cur().bracket.seeds || []).includes(r.id)).map((r) => `<tr><td style="width:45mm"><b>${esc(r.name)}</b></td><td>${pathText(fr.br, r.id) || "-"}</td></tr>`).join("")}</tbody></table>
    <div class="pfoot"><span>LMVB · ${esc(doc.meta.name)} · ${esc(cat)}</span><span>Édité le ${new Date().toLocaleDateString("fr-FR")}</span></div>
  </section>`;
}
function planningSheet() {
  const m = doc.meta;
  const plan = Estime.planningOf(doc);
  const cd = Conducteur.ensureConducteur(doc);
  const start = Estime.fmtMin(plan.start);
  const finals = Estime.fmtMin(plan.finals);
  const courts = (cd.courts || []).map((t) => {
    const g = Conducteur.courtGender(cd, t);
    const gLab = g === "F" ? "Femmes" : g === "M" ? "Hommes" : "H/F";
    const lab = String(t) === "7" ? "7 optionnel" : String(t);
    return "Terrain " + lab + " · " + gLab;
  }).join(" · ");
  const rowsFor = (div) => {
    const waves = Estime.autoWaves(doc, div);
    const lines = [];
    waves.forEach((w) => (w.ids || []).forEach((id) => {
      const p = Estime.plannedOfMatch(doc, div, id);
      const clock = p.min != null ? Estime.fmtMin(p.min) : "à fixer";
      const note = p.unwritten && p.source !== "orga" ? "pas d'horaire sur la feuille" : (p.source === "louis" ? "feuille de Louis" : p.source === "orga" ? "saisi" : p.source === "auto" ? "recalculé" : "");
      lines.push(`<tr><td>${div === "F" ? "F" : "H"} M${id}</td><td class="c">${esc(clock)}</td><td>${esc(note)}</td></tr>`);
    }));
    return lines.join("") || `<tr><td colspan="3">Aucun match</td></tr>`;
  };
  const page = (div, title) => `<section class="page portrait">
    <div class="ps-head"><img src="/lmvb-logo.svg" alt=""><div><div class="ps-title">HORAIRES PRÉVUS</div><div class="ps-sub">${esc(m.name || "Étape")} · ${esc(title)}</div></div></div>
    <div class="ps-bar"><span class="pill">ÉTAPE</span> ${esc(fmtDate(m.date))}${m.place ? " · " + esc(m.place) : ""}</div>
    <p>Terrains : ${courts || "-"}</p>
    <p>Début ${esc(start)} · Durée prévue d'un match ${plan.durationMin} min · Finales ${esc(finals)}</p>
    <h3>${esc(title)}</h3>
    <table class="ps"><thead><tr><th>Match</th><th>Prévu</th><th>Note</th></tr></thead><tbody>${rowsFor(div)}</tbody></table>
    <p class="note2">Heures selon le plan saisi (feuilles de Louis ou ajustements organisateur). Les cases sans horaire écrit ne sont pas inventées. Finales suggérées sur les terrains 1 et 4.</p>
    <div class="pfoot"><span>LMVB · ${esc(m.name || "Étape")}</span><span>Édité le ${new Date().toLocaleDateString("fr-FR", { timeZone: "America/Martinique" })}</span></div>
  </section>`;
  return page("F", "Féminin") + page("M", "Masculin");
}
function renderPrint() {
  const what = ui.print, pools = C.poolsOf(cur());
  let pages = "";
  if (what === "horaires") pages += planningSheet();
  if (what === "pools" || what === "all") pages += pools.map((p, i) => poolSheet(p, i + 1)).join("") || `<section class="page portrait"><p>Aucune poule.</p></section>`;
  if ((what === "bracket" || what === "all") && Louis.usesLouis(cur())) {
    // Feuille de Louis : une page A4 paysage par catégorie affichée
    const d = cur(), spec = Louis.louisSpec(d), lay = Louis.louisLayout(Louis.louisSheet(d)), br = C.resolveBracket(d);
    const u = Math.min(277 / lay.width, 175 / lay.height);
    pages += `<section class="page landscape louis-print"><h3>${esc(doc.meta.name || "Étape")} · Tableau ${ui.div === "F" ? "Femmes" : "Hommes"}</h3>${louisSheetHTML(d, br, spec, lay, false, u.toFixed(4) + "mm")}</section>`;
  } else if (what === "bracket" || what === "all") {
    const lay = layoutFor(C.specOf(cur()));
    if (lay.split) {
      // 32 places : page 1 = tableau gagnant + phases finales, page 2 = tableau perdant + podium
      const u = Math.min(297 / lay.pageW, 200 / Math.max(lay.split, lay.pageH - lay.split));
      const sheet = bracketSheet(false);
      pages += `<section class="page landscape" style="--u:${u}mm"><div class="print-crop" style="height:calc(${lay.split}*var(--u))">${sheet}</div></section>`;
      pages += `<section class="page landscape" style="--u:${u}mm"><div class="print-crop" style="height:calc(${lay.pageH - lay.split}*var(--u))"><div style="margin-top:calc(${-lay.split}*var(--u))">${sheet}</div></div></section>`;
    } else {
      const u = Math.min(297 / lay.pageW, 210 / lay.pageH);
      pages += `<section class="page landscape" style="--u:${u}mm">${bracketSheet(false)}</section>`;
    }
  }
  if (what === "ranking" || what === "all") pages += rankingSheet();
  return `<div class="printbar no-print wrap"><button class="b sec" data-act="print-close">‹ Retour</button><button class="b" data-act="print-now">Imprimer / PDF</button><span class="muted small">Dans la fenêtre d'impression, choisis « Enregistrer au format PDF ».</span></div><div class="pages">${pages}</div>`;
}


function moveTiebreak(el, dir) {
  const ol = el.closest(".tb-order");
  if (!ol) return;
  const li = el.closest("li");
  const items = [...ol.querySelectorAll("li")];
  const i = items.indexOf(li), j = i + dir;
  if (i < 0 || j < 0 || j >= items.length) return;
  if (dir < 0) ol.insertBefore(li, items[j]);
  else ol.insertBefore(items[j], li);
  const hidden = ol.parentElement.querySelector(`input[name="${ol.dataset.tbPrefix}tiebreak"]`);
  if (hidden) hidden.value = [...ol.querySelectorAll("li")].map((x) => x.dataset.tb).join(",");
}

// ---------------- Actions ----------------
function nextOrder(map) { return Math.max(-1, ...Object.values(map).map((x) => x.order ?? 0)) + 1; }
function addTeams(names) {
  commit((d) => { let o = nextOrder(d.teams); names.map((s) => s.trim()).filter(Boolean).forEach((name) => { d.teams[C.uid("t")] = { name: name.slice(0, 80), order: o++ }; }); });
}
function regenPoolMatches(d, pid) {
  for (const [id, m] of Object.entries(d.matches)) if (m.poolId === pid) delete d.matches[id];
  const teams = C.poolTeams(d, pid);
  C.poolSchedule(teams.length).forEach(([a, b, r], i) => { d.matches[C.uid("m")] = { poolId: pid, a: teams[a].id, b: teams[b].id, ref: r != null ? teams[r].id : null, s: [], order: i }; });
}
function swapOrder(list, id, dir, key) {
  const i = list.findIndex((t) => t.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  const a = list[i], b = list[j];
  commit((d) => { list.forEach((t, k) => (d.teams[t.id][key] = k)); d.teams[a.id][key] = j; d.teams[b.id][key] = i; });
}

// ---------- Tableau Louis (feuille originale) ----------
function tabLouisBracket() {
  const d = cur();
  const sheet = Louis.louisSheet(d);
  const spec = Louis.louisSpec(d);
  const lay = Louis.louisLayout(sheet);
  const br = C.resolveBracket(d);
  const teams = C.teamsOf(d);
  const seeds = d.bracket.seeds || [];
  const used = new Set(seeds.filter(Boolean));
  const nSeeds = spec.seeds;
  const nAuto = C.pairsOf(d).length || teams.length;
  const seedEditor = readOnly ? "" : `<div class="card"><h2>Têtes de série, tableau de Louis (${sheet === "M" ? "hommes, 13 places, exempts 1-2-3" : "femmes, 14 places, exempts 1-2"})</h2>
    <p class="muted small">${nAuto ? `${nAuto} paire${nAuto > 1 ? "s" : ""} inscrite${nAuto > 1 ? "s" : ""}` : "Aucune paire inscrite pour l'instant"}. Les têtes de série suivent le classement global à l'issue des poules (tous les 1ers, puis les 2es…). Si une tête manque, elle est exemptée. Chaque case, l'arbitre, le terrain (T), l'heure et le format restent modifiables.</p>
    ${formulaPicker()}
    <details class="mt" data-keep-open="seeds-louis" ${seeds.slice(0, nSeeds).some(Boolean) ? "" : "open"}><summary>Têtes de série (1 à ${nSeeds}) : ${seeds.slice(0, nSeeds).filter(Boolean).length} placée${seeds.slice(0, nSeeds).filter(Boolean).length > 1 ? "s" : ""}</summary>
    <div class="row">${armBtnIf(seeds.some(Boolean) && Object.keys(d.bracket.results || {}).length, "seedpools", "Remplir depuis les poules", "Les résultats du tableau seront à ressaisir. Confirmer ?")}
      ${armBtnIf(seeds.some(Boolean) && Object.keys(d.bracket.results || {}).length, "seedorder", "Remplir depuis l'ordre des équipes", "Confirmer ?")}
      ${armBtnIf(seeds.some(Boolean) && Object.keys(d.bracket.results || {}).length, "seedinsc", "Remplir depuis les inscriptions", "Confirmer ?")}</div>
    <p class="muted small">Changer une tête efface les scores devenus caducs (bouton Annuler juste après).</p>
    <div class="seedgrid">${Array.from({ length: nSeeds }, (_, i) => `<label><b>(${i + 1})</b></label>${comboHTML({ dataCh: "seed", attrs: `data-i="${i}"`, value: seeds[i] || "", blank: "exempt", placeholder: "Rechercher une équipe…", options: teams.map((t) => ({ value: t.id, label: t.name, search: t.name, disabled: used.has(t.id) && seeds[i] !== t.id })) })}`).join("")}</div>
    </details>
  </div>`;
  const orgaFlags = !readOnly && spec.flags && spec.flags.length
    ? `<p class="muted small louis-flags-count">${spec.flags.length} point${spec.flags.length > 1 ? "s" : ""} à vérifier avec Louis (drapeau discret sous les cases concernées).</p>`
    : "";
  return `${quickScoreBar(br)}${seedEditor}
  <div class="card"><div class="row"><h2 class="grow">Tableau à double élimination · ${sheet === "M" ? "Hommes" : "Femmes"} (feuille de Louis)</h2>
    <button class="icon" data-act="zoom" data-v="-1" aria-label="Réduire">−</button><button class="icon" data-act="zoom" data-v="1" aria-label="Agrandir">+</button></div>
    ${readOnly ? "" : `<p class="muted small">Touche une case « Saisir » pour le score (ou ✎ pour corriger), changer l'entrée (GM/PM/tête), l'arbitre, le terrain T, l'heure ou le format. Le nom des équipes se résout tout seul dès qu'il est connu.</p>`}
    ${orgaFlags}
    <div class="bracket-scroll louis-scroll" data-keep-scroll="bscroll">${louisSheetHTML(d, br, spec, lay, !readOnly)}</div>
  </div>`;
}

function louisSlotText(d, br, resolvedSide) {
  const written = resolvedSide.written || "";
  const slot = resolvedSide.slot;
  let team = null;
  if (slot.kind === "seed") {
    const t = (d.bracket.seeds || [])[slot.n - 1];
    team = t && d.teams[t] ? t : (t ? C.BYE : null);
  } else if ((slot.kind === "gm" || slot.kind === "pm") && br.res[slot.n]) {
    const r = br.res[slot.n];
    if (r && r.status === "done") team = slot.kind === "gm" ? r.winner : r.loser;
    else if (r && (r.status === "bye" || r.status === "void") && slot.kind === "gm") team = r.winner;
  }
  if (team && team !== C.BYE && d.teams[team]) {
    const s = seedOf(team);
    return { text: `${s && written.trim() !== `(${s})` ? `(${s}) ` : ""}${C.callName(d, team)}`, kind: "team", written };
  }
  if (team === C.BYE) return { text: "exempt", kind: "bye", written };
  return { text: written || "-", kind: "ph", written };
}

function louisRefResolved(d, br, match) {
  const { ref, pick, flag } = Louis.effectiveRef(d, match);
  let name = "";
  const tid = pick || (ref.kind === "team" && ref.teamId) || null;
  if (tid && d.teams[tid]) name = C.callName(d, tid);
  else if ((ref.kind === "gm" || ref.kind === "pm") && br.res[ref.n] && br.res[ref.n].status === "done") {
    const t = ref.kind === "gm" ? br.res[ref.n].winner : br.res[ref.n].loser;
    if (t && t !== C.BYE && d.teams[t]) name = C.callName(d, t);
  }
  if (ref.kind === "pool") return { label: name ? `Arbitrage : ${name} (poule ${ref.n})` : `Arbitrage : poule ${ref.n}`, flag, ref, pick };
  return { label: Louis.formatRefLabel(ref, name), flag, ref, pick };
}

function louisSheetHTML(d, br, spec, lay, interactive, uCss) {
  const u = (ui.zoom || 1).toFixed(2);
  const boxes = spec.matches.map((m) => louisBoxHTML(d, br, spec, lay, m, interactive)).join("");
  const sched = `<div class="louis-sched">${spec.schedule.map(([h, ms]) => `<div><b>${esc(h)}</b> : ${esc(ms)}</div>`).join("")}</div>`;
  const notes = (spec.notes || []).map((n) => `<p class="louis-note">${esc(n)}</p>`).join("");
  return `<div class="louis-meta">${sched}${notes}</div>
  <div class="louis-canvas" style="--u:${uCss || u + "px"};width:calc(${lay.width}*var(--u));height:calc(${lay.height}*var(--u))">${boxes}</div>`;
}

function louisBoxHTML(d, br, spec, lay, m, interactive) {
  const pos = lay.pos[m.id];
  if (!pos) return "";
  const [x, y] = pos;
  const r = br.res[m.id] || { status: "pending" };
  const resA = Louis.effectiveSlot(d, m, "a");
  const resB = Louis.effectiveSlot(d, m, "b");
  const sa = louisSlotText(d, br, resA);
  const sb = louisSlotText(d, br, resB);
  const rf = louisRefResolved(d, br, m);
  const time = Louis.matchTime(d, m);
  const terr = Louis.matchTerrain(d, m);
  const title = m.title || ("M" + m.id);
  const flagKeys = [];
  if (resA.flag && !readOnly) flagKeys.push(resA.flag);
  if (resB.flag && !readOnly) flagKeys.push(resB.flag);
  if (rf.flag && !readOnly) flagKeys.push(rf.flag);
  if (m.flags && !readOnly) m.flags.forEach((k) => flagKeys.push(k));
  const uniq = [...new Set(flagKeys)];
  const flag = uniq.length ? `<div class="louis-verify" title="${esc(uniq.map((k) => Louis.LOUIS_FLAGS[k] || k).join(" · "))}">à vérifier avec Louis</div>` : "";
  const canTap = interactive && (r.status === "ready" || r.status === "done");
  const click = interactive ? `data-act="bm" data-v="${m.id}" role="button" tabindex="0"${canTap ? ` aria-label="${r.status === "done" ? "Corriger" : "Saisir"} le score du match ${m.id}"` : ""}` : "";
  const sideScore = (k) => {
    if (r.status !== "done") return "";
    if (r.forfeit) return r.forfeit === (k ? "B" : "A") ? "forf." : "";
    return (r.s || []).filter((x) => x && x[0] !== "" && x[0] != null).map((x) => x[k]).join(" ");
  };
  const liveOn = !!(d.bracket.info && d.bracket.info[m.id] && d.bracket.info[m.id].live && r.status !== "done");
  const st = `left:calc(${x}*var(--u));top:calc(${y}*var(--u))`;
  const won = (tid) => r.status === "done" && r.winner === tid;
  const tidFrom = (side) => {
    const slot = side.slot;
    if (slot.kind === "seed") return (d.bracket.seeds || [])[slot.n - 1] || null;
    if ((slot.kind === "gm" || slot.kind === "pm") && br.res[slot.n] && br.res[slot.n].status === "done") {
      return slot.kind === "gm" ? br.res[slot.n].winner : br.res[slot.n].loser;
    }
    return null;
  };
  return `<div class="lbx ${r.status} ${liveOn ? "live" : ""} ${m.isolated ? "isolated" : ""} ${m.side || ""} ${canTap ? "click" : ""}" style="${st}" ${click}>
    <div class="lbx-h"><span class="mn">${esc(title)}</span><span class="lt">T ${terr ? esc(terr) : "·"}</span>${time ? `<span class="tt">${esc(time)}</span>` : ""}${canTap ? `<span class="go" aria-hidden="true">${r.status === "done" ? "✎" : "Saisir"}</span>` : ""}</div>
    <div class="lbx-slot ${sa.kind} ${won(tidFrom(resA)) ? "w" : ""}"><span class="src">${esc(sa.written)}</span><span class="who">${esc(sa.text !== sa.written ? sa.text : (sa.kind === "team" ? sa.text : ""))}</span><span class="sc">${esc(sideScore(0))}</span></div>
    <div class="lbx-slot ${sb.kind} ${won(tidFrom(resB)) ? "w" : ""}"><span class="src">${esc(sb.written)}</span><span class="who">${esc(sb.text !== sb.written ? sb.text : (sb.kind === "team" ? sb.text : ""))}</span><span class="sc">${esc(sideScore(1))}</span></div>
    ${rf.label ? `<div class="lbx-ref">${esc(rf.label)}</div>` : `<div class="lbx-ref empty"></div>`}
    ${flag}
  </div>`;
}

function openLouisEditors(m) {
  // extra fields in the match sheet for orga
  const d = cur();
  if (readOnly || !Louis.usesLouis(d)) return "";
  const def = Louis.louisMatches(Louis.louisSheet(d)).find((x) => x.id === m);
  if (!def) return "";
  const L = d.bracket.louis || { slots: {}, refs: {}, terrains: {}, times: {}, formats: {}, refPicks: {} };
  const ea = Louis.effectiveSlot(d, def, "a");
  const eb = Louis.effectiveSlot(d, def, "b");
  const er = Louis.effectiveRef(d, def);
  const fmt = Louis.matchFormat(d, def) || {};
  const slotSelect = (which, curSlot) => {
    const v = `${curSlot.kind}:${curSlot.n || (curSlot.options || []).join(",")}`;
    const opts = [];
    const nMax = Louis.louisMeta(Louis.louisSheet(d)).nMatches;
    const seeds = Louis.louisMeta(Louis.louisSheet(d)).seeds;
    for (let i = 1; i <= seeds; i++) opts.push(`<option value="seed:${i}" ${curSlot.kind === "seed" && curSlot.n === i ? "selected" : ""}>Tête (${i})</option>`);
    for (let i = 1; i <= nMax; i++) {
      opts.push(`<option value="gm:${i}" ${curSlot.kind === "gm" && curSlot.n === i ? "selected" : ""}>GM${i}</option>`);
      opts.push(`<option value="pm:${i}" ${curSlot.kind === "pm" && curSlot.n === i ? "selected" : ""}>PM${i}</option>`);
    }
    return `<select id="ls-${which}">${opts.join("")}</select>`;
  };
  return `<details class="mt louis-edit"><summary>Entrées, arbitre, terrain, heure, format (feuille de Louis)</summary>
    <p class="muted small">Libellé écrit conservé. Un changement ici devient la source pour le flux automatique.</p>
    <div class="two"><div><label class="f">Case A (écrit : ${esc(ea.written || "-")})</label>${slotSelect("a", ea.slot)}</div>
    <div><label class="f">Case B (écrit : ${esc(eb.written || "-")})</label>${slotSelect("b", eb.slot)}</div></div>
    <label class="f">Arbitre</label>
    <input id="ls-ref-written" value="${esc((er.ref && er.ref.written) || "")}" placeholder="Libellé (PM4, poule 1…)">
    <label class="f">Équipe arbitre (si déjà connue)</label>
    ${comboHTML({ id: "ls-ref-pick", value: er.pick || "", blank: "pas encore choisi", placeholder: "Choisir l'équipe qui siffle…", options: C.teamsOf(d).map((t) => ({ value: t.id, label: t.name, search: t.name })) })}
    <div class="two"><div><label class="f">Heure</label><input id="bs-time" value="${esc(Louis.matchTime(d, def) || "")}"></div>
    <div><label class="f">Terrain (T)</label><input id="bs-court" value="${esc(Louis.matchTerrain(d, def) || "")}" placeholder="N° de terrain"></div></div>
    <div class="two"><div><label class="f">Sets gagnants</label><input id="ls-winsets" class="num" type="number" min="1" max="3" value="${esc(fmt.winSets || "")}" placeholder="défaut"></div>
    <div><label class="f">Points par set</label><input id="ls-points" class="num" type="number" min="1" value="${esc(fmt.points || "")}" placeholder="défaut"></div></div>
    <div class="row mt"><button class="b sm sec" type="button" data-act="louis-reset" data-v="${m}">Revenir aux libellés de Louis</button></div>
  </details>`;
}

// ---------- Conducteur de jeu ----------
function playAlertSound() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(); const g = ac.createGain();
    o.type = "sine"; o.frequency.value = 880;
    g.gain.value = 0.08;
    o.connect(g); g.connect(ac.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.45);
    o.stop(ac.currentTime + 0.5);
  } catch {}
}

function askNotifPermission() {
  if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {});
}

function fireConducteurAlert(alert) {
  if (readOnly || !alert) return;
  ui.cdAlert = alert;
  playAlertSound();
  try { if (navigator.vibrate) navigator.vibrate([200, 80, 220, 80, 200]); } catch {}
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification("Terrain libre", { body: alert.text, tag: "lmbv-court", silent: false });
    }
  } catch {}
}

function maybeFreeCourts() {
  if (readOnly || !doc) return;
  Conducteur.ensureConducteur(doc);
  const liveCopy = { ...(doc.meta.conducteur.live || {}) };
  for (const [court, live] of Object.entries(liveCopy)) {
    if (!live) continue;
    const q = Conducteur.fullQueue(doc);
    const item = q.find((x) => x.key === live.key);
    if (item && item.status === "done") {
      const res = Conducteur.finishMatch(doc, live.key);
      if (res.alert) fireConducteurAlert(res.alert);
    }
  }
}

function renderCdAlert() {
  const a = ui.cdAlert;
  if (!a || readOnly) return "";
  const next = a.next;
  const go = next ? `<button class="b" data-act="cd-launch" data-key="${esc(next.key)}" data-court="${esc(a.court)}">Lancer ${esc(next.label)} sur le terrain ${esc(a.court)}</button>` : "";
  return `<div class="cd-alert" role="alertdialog"><div class="cd-alert-in">
    <p><b>${esc(a.text)}</b></p>
    ${orgaE4() && a.next ? `<p class="cd-alert-names">${orgaTeamHTML(cur(doc, a.next.div), a.next.a, "", false)}<span class="cd-call-x"> contre </span>${orgaTeamHTML(cur(doc, a.next.div), a.next.b, "", false)} ${courtBadge(a.court, "")}</p>` : ""}
    ${a.blockedReason && a.strict && a.next && a.next.key !== a.strict.key ? `<p class="muted small">${esc(a.strict.label)} est bloqué : ${esc(a.blockedReason)} Le prochain lançable est proposé ci-dessus.</p>` : ""}
    <div class="row mt">${go}<button class="b sec" data-act="cd-alert-dismiss">OK</button></div>
  </div></div>`;
}


function callPanel(item, { kicker, court, live } = {}) {
  if (!item) return "";
  const view = cur(doc, item.div);
  const a = C.callName(view, item.a);
  const b = C.callName(view, item.b);
  let ref = item.ref ? C.callName(view, item.ref) : (item.refLabel || "");
  ref = String(ref).replace(/^arbitrage\s*:\s*/i, "");
  const terr = court || item.court || "";
  const est = doc ? Estime.estimateForItem(Estime.estimateMap(doc), item) : null;
  const eta = etaText(est);
  return `<div class="cd-call ${live ? "is-live" : ""}">
    <p class="cd-call-k">${esc(kicker || (live ? "En cours" : "À l'annonce"))}${terr ? ` · Terrain ${esc(String(terr))}` : ""}${eta ? ` · <span class="eta">${esc(eta)}</span>` : ""} · ${esc(item.label || "")} · ${item.div === "F" ? "Féminin" : "Masculin"}</p>
    <p class="cd-call-vs">${orgaE4() ? orgaTeamHTML(view, item.a, "", false) : `<span>${esc(a)}</span>`}<span class="cd-call-x">contre</span>${orgaE4() ? orgaTeamHTML(view, item.b, "", false) : `<span>${esc(b)}</span>`}</p>
    ${orgaE4() ? `<p class="cd-call-court">${courtBadge(terr, "")}</p>` : ""}
    ${ref ? `<p class="cd-call-ref">Arbitrage : ${esc(ref)}</p>` : ""}
  </div>`;
}
function freeCourtE4(c, g) {
  const lab = (dv) => (dv === "F" ? "femmes" : "hommes");
  const short = (it) => `${esc(C.callName(cur(doc, it.div), it.a))} contre ${esc(C.callName(cur(doc, it.div), it.b))}`;
  const mains = c.gender ? [c.gender] : ["M", "F"];
  const main = mains.map((dv) => {
    // Une finale ou petite finale se propose d'abord sur son terrain prévu, s'il est libre.
    const it = Conducteur.launchableFor(doc, dv, 12).find((x) => { if (!Conducteur.isFinalItem(x)) return true; const sc = Conducteur.suggestCourt(doc, x); return !sc || sc === c.court; });
    if (!it) return `<p class="muted small">Aucun match ${lab(dv)} prêt à lancer ici.</p>`;
    return `<p class="small cd-free-names">${orgaTeamHTML(cur(doc, it.div), it.a, "", false)}<span class="cd-call-x"> contre </span>${orgaTeamHTML(cur(doc, it.div), it.b, "", false)}</p>
      <button class="b" data-act="cd-launch" data-key="${esc(it.key)}" data-court="${esc(c.court)}">Lancer ${esc(it.label)} (${it.div === "F" ? "F" : "H"}) ici</button>`;
  }).join("");
  let cross = "";
  if (c.gender) {
    const od = c.gender === "F" ? "M" : "F";
    const list = Conducteur.launchableFor(doc, od, 8);
    cross = `<details class="cd-cross" data-keep-open="cd-cross-${esc(c.court)}"><summary class="b sm sec">Lancer un match ${lab(od)} ici</summary>
      <div class="cd-cross-list">${list.length ? list.map((it) => `<button class="b sm sec" data-act="cd-launch" data-key="${esc(it.key)}" data-court="${esc(c.court)}">${esc(it.label)} : ${short(it)}</button>`).join("") : `<p class="muted small">Aucun match ${lab(od)} prêt à lancer.</p>`}</div></details>`;
  }
  return `<article class="cd-court free ${c.optional ? "optional" : ""}" id="cd-court-${esc(c.court)}"><h3>Terrain ${esc(c.court)} <span class="muted">${c.optional ? "optionnel · " : ""}${g}</span></h3>
    <p class="ok-msg">Libre</p><p class="muted small">${c.gender ? `Réservé aux ${lab(c.gender)}` : "Hommes ou femmes"}</p>
    ${main}${cross}</article>`;
}
function tabConducteur() {
  if (!readOnly && (location.hostname === "127.0.0.1" || location.hostname === "localhost")) {
    try {
      const raw = sessionStorage.getItem("lmbv:demo-alert");
      if (raw) { ui.cdAlert = JSON.parse(raw); sessionStorage.removeItem("lmbv:demo-alert"); }
    } catch {}
  }
  if (readOnly) return `<div class="card"><p>Le conducteur de jeu est réservé à l'organisateur.</p></div>`;
  askNotifPermission();
  const cd = Conducteur.ensureConducteur(doc);
  const snap = Conducteur.courtSnapshot(doc);
  const prop = Conducteur.nextProposal(doc);
  const q = Conducteur.fullQueue(doc);
  const estMap = Estime.estimateMap(doc);
  const upcoming = q.filter((x) => !x.skip && x.status !== "done" && x.status !== "bye" && x.status !== "live").slice(0, 12);
  const sugg = prop.launchable ? Conducteur.suggestCourts(doc, prop.launchable) : [];
  const courts = snap.map((c) => {
    const g = c.gender ? (c.gender === "F" ? "F" : "H") : "H/F";
    const sug = sugg.find((s) => s.court === c.court);
    const gNote = sug && sug.otherGender ? `<p class="muted small">Prévu ${g}, aussi proposable (libre).</p>` : "";
    if (c.state === "free" && E4B.isE4(doc)) return freeCourtE4(c, g);
    if (c.state === "free") {
      return `<article class="cd-court free ${c.optional ? "optional" : ""}" id="cd-court-${esc(c.court)}"><h3>Terrain ${esc(c.court)} <span class="muted">${c.optional ? "optionnel · " : ""}${g}</span></h3><p class="ok-msg">Libre</p>${gNote}
        ${prop.launchable ? `<button class="b" data-act="cd-launch" data-key="${esc(prop.launchable.key)}" data-court="${esc(c.court)}">Lancer ${esc(prop.launchable.label)} ici</button>` : ""}</article>`;
    }
    const it = c.item;
    return `<article class="cd-court live ${c.optional ? "optional" : ""}" id="cd-court-${esc(c.court)}"><h3>Terrain ${esc(c.court)} <span class="muted">${c.optional ? "optionnel · " : ""}${g}</span></h3>
      <p><span class="pulse"></span> <b>En cours</b> : ${orgaE4() && it && it.a ? `${esc(it.label || "")} (${it.div === "F" ? "F" : "H"}) : ${orgaTeamHTML(cur(doc, it.div), it.a, "", false)} contre ${orgaTeamHTML(cur(doc, it.div), it.b, "", false)}` : esc(Conducteur.describeItem(doc, it))}</p>
      <div class="row mt"><button class="b" data-act="cd-finish" data-court="${esc(c.court)}">Terminé</button>${it && it.key ? `<button class="b sec" data-act="cd-score" data-key="${esc(it.key)}">Saisir le score</button>` : ""}</div>
    </article>`;
  }).join("");
  let otherBlock = "";
  if (E4B.isE4(doc)) {
    const freeAll = snap.filter((c) => c.state === "free");
    const rows = [...Conducteur.launchableFor(doc, "M", 6), ...Conducteur.launchableFor(doc, "F", 6)].map((it) => {
      const others = freeAll.filter((c) => !Conducteur.courtFitsDiv(doc, c.court, it.div));
      if (!others.length) return "";
      return `<details class="cd-other" data-keep-open="cd-other-${esc(it.key)}"><summary>Autre terrain pour ${esc(it.label)} (${it.div === "F" ? "F" : "H"})</summary><div class="row wrap mt">${others.map((c) => `<button class="b sm sec" data-act="cd-launch" data-key="${esc(it.key)}" data-court="${esc(c.court)}">Terrain ${esc(c.court)}</button>`).join("")}</div></details>`;
    }).join("");
    if (rows) otherBlock = `<div class="card cd-other-card"><h2>Autre terrain</h2><p class="muted small">Pour se réorganiser, on peut lancer un match sur un terrain libre de l'autre catégorie.</p>${rows}</div>`;
  }
  const queueLi = (it, first) => {
    const blocked = Conducteur.whyBlocked(doc, it);
    let act = "";
    if (!blocked && !E4B.isE4(doc)) act = `<button class="b sm" data-act="cd-launch" data-key="${esc(it.key)}">${first ? "Lancer" : "Lancer (option)"}</button>`;
    else if (!blocked) {
      const sc = Conducteur.suggestCourt(doc, it);
      const freeAll = snap.filter((c) => c.state === "free" && c.court !== sc);
      act = `<div class="cd-q-act">${sc ? `<button class="b sm" data-act="cd-launch" data-key="${esc(it.key)}" data-court="${esc(sc)}">Lancer sur le terrain ${esc(sc)}</button>` : ""}
        ${freeAll.length ? `<details class="cd-pick" data-keep-open="cd-pick-${esc(it.key)}"><summary class="b sm sec">${sc ? "Autre terrain" : "Lancer : choisir le terrain"}</summary><div class="row wrap mt">${freeAll.map((c) => `<button class="b sm sec" data-act="cd-launch" data-key="${esc(it.key)}" data-court="${esc(c.court)}">Terrain ${esc(c.court)}</button>`).join("")}</div></details>` : (sc ? "" : `<span class="muted small">Aucun terrain libre</span>`)}</div>`;
    }
    return `<li class="${blocked ? "blocked" : "ok"} ${first ? "next" : ""}">
      <div><b>${esc(it.label)}</b> <span class="muted">${it.div === "F" ? "F" : "H"}</span><br>
      <span class="small">${orgaE4() ? `<span class="orga-q">${orgaTeamHTML(cur(doc, it.div), it.a, "", false)}<span class="cd-call-x"> contre </span>${orgaTeamHTML(cur(doc, it.div), it.b, "", false)}</span>${courtBadge(it.court || "", "")}` : `${esc(Conducteur.describeItem(doc, it))}${it.court ? " · Terrain " + esc(it.court) : ""}`}${(() => { const est = Estime.estimateForItem(estMap, it); const lab = etaText(est); return lab ? ` · <span class="eta">${esc(lab)}</span>` : ""; })()}</span>
      ${blocked ? `<br><span class="warn small">${esc(blocked)}</span>` : ""}</div>
      ${act}
    </li>`;
  };
  const queueOf = (list) => list.map((it, i) => queueLi(it, i === 0)).join("") || "<li>Tous les matchs sont lancés ou terminés.</li>";
  const pendingOf = (div) => q.filter((x) => x.div === div && !x.skip && x.status !== "done" && x.status !== "bye" && x.status !== "live").slice(0, 8);
  const queueHTML = E4B.isE4(doc)
    ? `<h3>Hommes</h3><ul class="cd-queue">${queueOf(pendingOf("M"))}</ul><h3>Femmes</h3><ul class="cd-queue">${queueOf(pendingOf("F"))}</ul>`
    : `<ul class="cd-queue">${queueOf(upcoming)}</ul>`;
  const genderRow = cd.courts.filter((t) => t !== "7").map((t, i) => {
    const g = Conducteur.courtGender(cd, t) || "";
    return `<label class="cd-g">Terrain <input class="num" data-ch="cd-rename" data-i="${i}" value="${esc(t)}" aria-label="Nom du terrain"><select data-ch="cd-gender" data-court="${esc(t)}" aria-label="Catégorie du terrain ${esc(t)}">
      <option value="M" ${g === "M" ? "selected" : ""}>Hommes</option>
      <option value="F" ${g === "F" ? "selected" : ""}>Femmes</option>
      <option value="" ${!g ? "selected" : ""}>Les deux</option>
    </select></label>`;
  }).join("");
  const otherFree = sugg.filter((s) => s.otherGender);
  const planCard = courtPlanCard({
    highlight: ui.planHighlight,
    include7: !!cd.court7,
    interactive: true,
    genderOf: (id) => Conducteur.courtGender(cd, id),
  });
  return `
  <div class="card cd-call-card"><h2>Annonce au micro</h2>
    <p class="muted small">À l'annonce : les prénoms (initiale du nom si le prénom est en double dans le tableau). Les classements officiels restent en nom + prénom.</p>
    ${snap.filter((c) => c.state === "live").map((c) => callPanel(c.item, { kicker: "En cours", court: c.court, live: true })).join("")}
    ${E4B.isE4(doc) ? (() => {
      const calls = ["M", "F"].map((dv) => Conducteur.launchableFor(doc, dv, 1)[0]).filter(Boolean);
      if (!calls.length) return snap.some((c) => c.state === "live") ? "" : `<p class="muted">Aucun match à annoncer pour le moment.</p>`;
      return calls.map((it) => callPanel(it, { kicker: `Prochain appel ${it.div === "F" ? "femmes" : "hommes"}`, court: (Conducteur.suggestCourt(doc, it) || "") })).join("");
    })() : (prop.launchable ? callPanel(prop.launchable, { kicker: "Prochain appel", court: (Conducteur.suggestCourt(doc, prop.launchable) || "") }) : (snap.some((c) => c.state === "live") ? "" : `<p class="muted">Aucun match à annoncer pour le moment.</p>`))}
  </div>
  <div class="cd-courts">${courts}</div>
  ${otherBlock}
  <div class="card"><h2>Prochain dans l'ordre</h2>
    ${prop.strict ? `<p>${esc(Conducteur.describeItem(doc, prop.strict))}</p>${prop.blockedReason ? `<p class="warn">${esc(prop.blockedReason)}</p>` : `<p class="ok-msg">Prêt à lancer.</p>`}` : `<p>Plus rien à lancer.</p>`}
    ${prop.launchable && prop.strict && prop.launchable.key !== prop.strict.key ? `<p>Option : lancer ${esc(Conducteur.describeItem(doc, prop.launchable))} (premier match lançable).</p>` : ""}
    ${otherFree.length && prop.launchable ? `<p>Aussi libre : ${otherFree.map((s) => "terrain " + s.court + " (prévu " + (s.gender === "F" ? "F" : "H") + ")").join(", ")}, tu peux y lancer ce match.</p>` : ""}
  </div>
  <div class="card"><h2>File d'attente</h2>
    ${queueHTML}
  </div>
  <details class="card cd-settings" data-keep-open="cd-settings"><summary><h2>Réglages des terrains et du plan</h2></summary>
    <p class="muted small">Défaut : terrains 1-2-3 hommes, 4-5-6 femmes. ${E4B.isE4(doc) ? "Les matchs hommes sont proposés sur les terrains 1, 2, 3 et le 7 (si activé), les matchs femmes sur les terrains 4, 5, 6 et le 7 (si activé). Pour se réorganiser, « Autre terrain » permet de lancer un match sur un terrain libre de l'autre catégorie. Finales : hommes sur le 1, femmes sur le 4. Petites finales : hommes sur le 2, femmes sur le 5." : "Tu peux lancer tout match sur tout terrain libre, les suggestions seulement guident (y compris un terrain de l'autre tableau s'il est libre). Finales et petites finales : terrains 1 et 4 (contre-jour), modifiables."} File : poules F puis H, puis M1 F, M1 H… Alertes « terrain libre » : locales, sur cet appareil.</p>
    <label class="f">Affectation des terrains (modifiable)</label>
    <div class="cd-genders">${genderRow}</div>
    <label class="row mt"><input type="checkbox" data-ch="cd-7" ${cd.court7 ? "checked" : ""}> Activer le terrain 7 (optionnel, à gauche du 6 sur le plan)</label>
    <label class="f mt">Plan de cette étape</label>
    <p class="muted small">Plan de la Plage du Coin. Remplaçable pour cette étape seulement (WebP ou JPEG, 300 Ko max.).</p>
    <div class="row wrap"><input type="file" accept="image/webp,image/jpeg,image/png" data-ch="plan-file" aria-label="Remplacer le plan de l'étape">
      ${planMeta(doc).custom ? `<button type="button" class="b sm sec" data-act="plan-reset">Revenir au plan par défaut</button>` : ""}</div>
    ${typeof Notification !== "undefined" && Notification.permission !== "granted" ? `<div class="row mt"><button class="b sm sec" data-act="cd-notif">Autoriser les notifications</button></div>` : ""}
  </details>
  ${planCard}
  ${renderPlanningCard()}`;
}


async function ingestPlanFile(file) {
  if (!file || !doc) return;
  const max = 300 * 1024;
  try {
    const dataUrl = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = rej;
      fr.readAsDataURL(file);
    });
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = dataUrl;
    });
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 2000 / img.width);
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    let out = "";
    for (let q = 0.82; q >= 0.48; q -= 0.08) {
      const cand = canvas.toDataURL("image/webp", q);
      const bytes = Math.ceil((cand.length - 22) * 3 / 4);
      if (bytes <= max) { out = cand; break; }
    }
    if (!out) return toast("Image trop lourde (300 Ko maximum).");
    try { localStorage.setItem(PLAN_IMG_KEY(doc.id), out); } catch { return toast("Impossible d'enregistrer le plan sur cet appareil."); }
    doc.meta.plan = { custom: true, updated: Date.now(), mime: "image/webp" };
    store.save(doc); ui.savedAt = Date.now(); schedulePush();
    if (getCode()) {
      const blob = await (await fetch(out)).blob();
      const headers = { "content-type": "image/webp", "x-organiser-code": getCode() };
      fetch(`${API_BASE}/api/live/${encodeURIComponent(doc.id)}/plan`, { method: "PUT", headers, body: blob }).catch(() => {});
    }
    toast("Plan de l'étape enregistré");
    render();
  } catch {
    toast("Ce fichier n'a pas pu être lu comme image.");
  }
}

function findQueueItem(key) {
  return Conducteur.fullQueue(doc).find((x) => x.key === key);
}

// ---------- Contrôle du classement général (recalcul = vérification) ----------
function etapeRowsOf(docC) {
  return (docC.rows || []).map((r) => {
    const pts = Gen.parseCell((r.cells || [])[0]).points;
    const forfeit = Gen.parseCell((r.cells || [])[0]).forfeit;
    return { p1: r.p1, p2: r.p2, points: pts, forfeit, rank: r.rank };
  });
}

function computeGeneralCheck(div) {
  const all = ((site.content && site.content.classements) || []).filter((c) => !c.archived);
  const etapes = all.filter((c) => c.kind === "etape" && c.div === div).sort((a, b) => a.etape - b.etape);
  const official = all.find((c) => c.kind === "general" && c.current && c.div === div);
  let rows = [];
  const history = Gen.buildPlayerHistory(etapes.map((e) => etapeRowsOf(e)));
  etapes.forEach((e, i) => {
    rows = Gen.applyEtapeToGeneral({
      generalRows: rows.map((r) => ({ ...r, cells: Gen.cellsWithoutTotal(r) })),
      etapeRows: etapeRowsOf(e),
      etapeIndex: i,
      nEtapes: etapes.length,
      history,
      retrospective: "any",
    });
  });
  const computed = Gen.finalizeGeneralDoc({ rows, div, nEtapes: etapes.length, id: "check-" + div });
  const cmp = official ? Gen.compareGenerals(official.rows, computed.rows) : { ok: !rows.length, mismatches: [] };
  return { official, computed, etapes, compare: cmp };
}

function renderGeneralCheck() {
  if (!site.asOrganiser && ui.page !== "tournoi" && ui.page !== "home") return "";
  const blocks = ["F", "M"].map((div) => {
    const { official, computed, compare, etapes } = computeGeneralCheck(div);
    const list = (compare && compare.mismatches) || [];
    const diffs = list.slice(0, 16).map((m) => {
      const extra = m.type === "values" || m.type === "total" ? ` : officiel ${m.expectedTotal} / calculé ${m.gotTotal}` : m.type === "missing" ? " : au PDF officiel, absent du recalcul" : m.type === "extra" ? " : au recalcul seulement" : "";
      return `<li>${esc(m.pair || JSON.stringify(m))}${esc(extra)}</li>`;
    }).join("");
    return `<div><h3>${div === "F" ? "Féminin" : "Masculin"}</h3>
      <p class="muted small">Le site affiche le PDF officiel tel quel. Le recalcul ci-dessous est seulement un contrôle.</p>
      ${official ? `<p>Officiel affiché : <b>${esc(official.title)}</b> (${(official.rows || []).length} binômes).</p>` : `<p>Pas de général officiel chargé.</p>`}
      <p>Recalcul d'après les ${etapes.length} étape${etapes.length > 1 ? "s" : ""} officielles : ${(computed.rows || []).length} binômes.</p>
      ${diffs ? `<ul class="muted small">${diffs}</ul>` : `<p class="ok-msg">Pas d'écart listé entre le PDF officiel et le recalcul (hors corrections déjà notées sur le PDF).</p>`}
    </div>`;
  }).join("");
  return `<div class="card"><h2>Classement général, contrôle</h2>
    <p class="muted small">Le document officiel reste la source publique. Relis le recalcul avant une éventuelle nouvelle édition.</p>
    <div class="cols2">${blocks}</div>
  </div>`;
}


const actions = {
  tab: (v) => { ui.tab = v; ui.armed = null; history.replaceState(null, "", tabUrl(v)); render(); window.scrollTo(0, 0); },
  div: (v) => { ui.div = v === "F" ? "F" : "M"; ui.editPair = null; ui.armed = null; history.replaceState(null, "", tabUrl()); render(); window.scrollTo(0, 0); },
  undo: () => undoLast(),
  "ff-general": (_, el) => previewGeneralForfeit(el.dataset.id),
  "confirm-cancel": () => { ui.confirm = null; render(); },
  "confirm-ok": () => { const fn = ui.confirm && ui.confirm.apply; ui.confirm = null; if (fn) fn(); else render(); },
  "tb-up": (_, el) => moveTiebreak(el, -1),
  "tb-down": (_, el) => moveTiebreak(el, 1),

  arm: (v) => {
    if (ui.armed === v) { ui.armed = null; return doArmed(v); }
    ui.armed = v; render(); clearTimeout(ui.armTimer); ui.armTimer = setTimeout(() => { if (ui.armed === v) { ui.armed = null; render(); } }, 4000);
  },
  "team-up": (_, el) => swapOrder(C.teamsOf(cur()), el.dataset.id, -1, "order"),
  "team-down": (_, el) => swapOrder(C.teamsOf(cur()), el.dataset.id, 1, "order"),
  "team-del": (_, el) => { ui.armed = null; if (hasProgress()) return previewTeamRemoval(el.dataset.id); doArmed("delteam:" + el.dataset.id); },
  "player-del": (_, el) => { ui.armed = null; doArmed("delplayer:" + el.dataset.id); },
  "inspair-del": (_, el) => {
    ui.armed = null;
    const p = cur().pairs[el.dataset.id];
    if (p && p.teamId && hasProgress()) return previewTeamRemoval(p.teamId);
    doArmed("delinspair:" + el.dataset.id);
  },
  "pair-edit": (_, el) => { ui.editPair = el.dataset.id; render(); },
  "pair-cancel": () => { ui.editPair = null; render(); },
  "bracket-auto": () => commit((d) => { d.bracket.nTeams = null; d.bracket.size = null; }),
  "reuse-pairs": () => doArmed("reuse-pairs"),
  seedinsc: () => doArmed("seedinsc"),
  genpools: () => doArmed("genpools"),
  "pt-up": (_, el) => { const t = cur().teams[el.dataset.id]; swapOrder(C.poolTeams(cur(), t.poolId), el.dataset.id, -1, "poolOrder"); },
  "pt-remove": (_, el) => commit((d) => { const t = d.teams[el.dataset.id]; const pid = t.poolId; delete t.poolId; for (const [id, m] of Object.entries(d.matches)) if (m.poolId === pid && (m.a === t.id || m.b === t.id)) delete d.matches[id]; }),
  "pm-del": (_, el) => commit((d) => delete d.matches[el.dataset.id]),
  "pm-add": (_, el) => { const pid = el.dataset.id, a = document.getElementById("nm-a-" + pid).value, b = document.getElementById("nm-b-" + pid).value; if (!a || !b || a === b) return toast("Choisis deux équipes différentes"); commit((d) => { d.matches[C.uid("m")] = { poolId: pid, a, b, s: [], order: nextOrder(Object.fromEntries(Object.entries(d.matches).filter(([, m]) => m.poolId === pid))) }; }); },
  "pm-live": (_, el) => {
    if (doc && E4B.isE4(doc)) {
      const key = `pool:${ui.div}:${el.dataset.id}`;
      const cd = Conducteur.ensureConducteur(doc);
      const onCourt = Object.entries(cd.live || {}).find(([, l]) => l && l.key === key);
      if (onCourt) {
        Conducteur.finishOnCourt(doc, onCourt[0]);
        store.save(doc); ui.savedAt = Date.now(); schedulePush(); render();
        return toast(`Direct arrêté, terrain ${onCourt[0]} libéré`);
      }
      const it = findQueueItem(key);
      const m = cur().matches[el.dataset.id];
      if (it && m && !m.live) {
        const court = Conducteur.suggestCourt(doc, it);
        if (court && !Conducteur.whyBlocked(doc, it)) {
          const res = Conducteur.launchMatch(doc, it, court);
          if (res.ok) { store.save(doc); ui.savedAt = Date.now(); schedulePush(); render(); return toast(`${it.label} lancé sur le terrain ${res.court}`); }
        }
      }
    }
    commit((d) => { const m = d.matches[el.dataset.id]; if (m) m.live = !m.live; });
  },
  "bm-live": (v) => commit((d) => { d.bracket.info = d.bracket.info || {}; const info = d.bracket.info[+v] || {}; info.live = !info.live; d.bracket.info[+v] = info; }),
  "code-forget": () => { setCode(""); ui.cloud = null; ui.codeOk = false; toast("Code oublié sur cet appareil"); fetchSite().then(route); },
  "access-open": () => saveAccess({ open: true }),
  "access-close": () => saveAccess({ open: false }),
  "cdiv": (v) => {
    ui.div = v === "F" ? "F" : "M";
    if (ui.page === "stats" && !location.hash) {
      try { history.replaceState(null, "", "/stats/" + ui.div); } catch (e) {}
    }
    render();
  },
  "plan-recompute": () => {
    if (!doc || readOnly) return;
    commit((d) => {
      d.meta = d.meta || {};
      const curp = d.meta.planning || {};
      d.meta.planning = { ...curp, auto: true, overrides: {} };
    }, { undo: "Horaires recalculés" });
    toast("Horaires recalculés selon le nombre d'équipes et les terrains");
  },

  "cedition": (v) => { ui.edition = v; render(); },
  "cd-alert-dismiss": () => { ui.cdAlert = null; render(); },
  "cd-notif": () => { askNotifPermission(); toast("Demande de notification envoyée"); },
  "cd-launch": (_, el) => {
    const item = findQueueItem(el.dataset.key);
    if (!item) return toast("Match introuvable");
    const court = el.dataset.court || Conducteur.suggestCourt(doc, item);
    if (!court) return toast("Aucun terrain libre de cette catégorie : choisis un terrain dans la liste.");
    const res = Conducteur.launchMatch(doc, item, court);
    if (!res.ok) return toast(res.error);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); ui.cdAlert = null;
    toast(`${item.label} lancé sur le terrain ${res.court}`);
    render();
  },
  "cd-finish": (_, el) => {
    const live = (Conducteur.ensureConducteur(doc).live || {})[el.dataset.court];
    const res = Conducteur.finishOnCourt(doc, el.dataset.court);
    if (!res.ok) return toast(res.error);
    if (res.alert) fireConducteurAlert(res.alert);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); render();
    const it = live && findQueueItem(live.key);
    if (it && it.status !== "done") toast(`Terrain ${res.court} libéré. Score de ${it.label} (${it.div === "F" ? "F" : "H"}) pas encore saisi : le match revient dans la file.`);
  },
  "cd-score": (_, el) => {
    const it = findQueueItem(el.dataset.key);
    if (!it) return toast("Match introuvable");
    ui.div = it.div;
    if (it.phase === "bracket" && E4B.isE4(doc)) { render(); openE4Sheet(it.id); return; }
    if (it.phase === "bracket") { location.hash = `#/t/${doc.id}/tableau/${it.div}`; return; }
    ui.scrollTo = `pm-${it.id}`;
    location.hash = `#/t/${doc.id}/poules/${it.div}`;
  },
  "remote-open": (_, el) => {
    const id = el.dataset.id;
    if (!id) return;
    api("/" + encodeURIComponent(id)).then(({ ok, data }) => {
      if (!ok || !data.doc) return toast("Impossible de charger cette étape");
      const d = normalizeDoc(data.doc);
      store.save(d);
      location.hash = `#/t/${d.id}/inscriptions`;
    }).catch(() => toast("Hors ligne"));
  },
  "live-publish": () => {
    if (!doc) return;
    doc.meta.status = "public";
    doc.meta.livePublic = true;
    store.save(doc); ui.savedAt = Date.now(); schedulePush();
    toast("Étape publiée en direct");
    render();
  },
  "live-draft": () => {
    if (!doc) return;
    doc.meta.status = "brouillon";
    doc.meta.livePublic = false;
    store.save(doc); ui.savedAt = Date.now(); schedulePush();
    toast("Étape repassée en brouillon (invisible sur /live)");
    render();
  },
  "plan-highlight": (_, el) => highlightCourt(el.dataset.court),
  "plan-tap": (_, el) => {
    const court = el.dataset.court;
    if (!court) return;
    if (!doc || readOnly) return highlightCourt(court);
    const cd = Conducteur.ensureConducteur(doc);
    if (cd.live[court]) return highlightCourt(court);
    let pick = Conducteur.nextProposal(doc).launchable;
    if (E4B.isE4(doc)) {
      const g = Conducteur.courtGender(cd, court);
      const cands = (g ? [g] : ["M", "F"]).map((dv) => Conducteur.launchableFor(doc, dv, 1)[0]).filter(Boolean).sort((a, b) => a.seq - b.seq);
      pick = cands[0] || null;
    }
    if (!pick) return highlightCourt(court);
    const res = Conducteur.launchMatch(doc, pick, court);
    if (!res.ok) return toast(res.error);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); ui.cdAlert = null;
    toast(`${pick.label} lancé sur le terrain ${res.court}`);
    highlightCourt(court);
  },
  "plan-reset": () => {
    if (!doc) return;
    try { localStorage.removeItem(PLAN_IMG_KEY(doc.id)); } catch {}
    if (doc.meta.plan) delete doc.meta.plan;
    store.save(doc); ui.savedAt = Date.now(); schedulePush();
    if (getCode()) fetch(`${API_BASE}/api/live/${encodeURIComponent(doc.id)}/plan`, { method: "DELETE", headers: { "x-organiser-code": getCode() } }).catch(() => {});
    toast("Plan par défaut rétabli pour cette étape");
    render();
  },
  "louis-reset": (v) => {
    const m = +v;
    commit((d) => {
      Louis.clearLouisOverride(d, m, "a");
      Louis.clearLouisOverride(d, m, "b");
      Louis.clearLouisOverride(d, m, "ref");
      Louis.clearLouisOverride(d, m, "terrain");
      Louis.clearLouisOverride(d, m, "time");
      Louis.clearLouisOverride(d, m, "format");
    });
    closeSheet();
    toast("Libellés de Louis rétablis pour M" + m);
  },

  copylive: async () => { const v = document.getElementById("livelink-in")?.value || (doc ? liveUrl(doc.id) : ""); try { await navigator.clipboard.writeText(v); toast("Lien copié"); } catch { document.getElementById("livelink-in")?.select(); toast("Sélectionné : copie-le"); } },
  zoom: (v) => { ui.zoom = Math.min(2.2, Math.max(0.5, ui.zoom * (v > 0 ? 1.2 : 1 / 1.2))); render(); },
  seedpools: () => doArmed("seedpools"),
  seedorder: () => doArmed("seedorder"),
  bm: (v) => openMatchSheet(+v),
  e4m: (v) => openE4Sheet(+v),
  "e4-save": (v) => {
    const n = +v, view = cur(), r = E4B.resolveE4(view).res[n];
    if (!r || !r.a || !r.b) return;
    const rules = C.rulesOf(view, E4B.e4Phase(n)), rows = C.setSlots(rules), s = [];
    for (let i = 0; i < rows; i++) { const x = document.getElementById("bs-" + i + "-0").value, y = document.getElementById("bs-" + i + "-1").value; if (x !== "" || y !== "") s.push([x === "" ? "" : +x, y === "" ? "" : +y]); }
    const forfeit = document.getElementById("bs-ff").value || null;
    if (!forfeit && !C.scoreOf(s, null, rules)) { document.getElementById("bs-err").textContent = "Score incomplet selon le format (" + formatRules(view, E4B.e4Phase(n)) + ")."; return; }
    const wasDone = r.status === "done";
    commit((d) => E4B.setE4Result(d, n, r.a, r.b, s, forfeit), { undo: wasDone ? E4B.e4Label(n) + " corrigé" : E4B.e4Label(n) });
    closeSheet();
  },
  "e4-clear": (v) => { closeSheet(); commit((d) => E4B.clearE4Result(d, +v), { undo: "Score " + E4B.e4Label(+v) + " effacé" }); },
  "sheet-close": () => closeSheet(),
  "bm-save": (v) => {
    const m = +v, br = C.resolveBracket(cur()), r = br.res[m];
    const spec = C.specOf(cur()); const brRules = C.rulesOf(cur(), (spec.demi.includes(+v) || +v === spec.finale || +v === spec.third) ? "finals" : "bracket"); const rows = C.setSlots(brRules), s = [];
    for (let i = 0; i < rows; i++) { const a = document.getElementById(`bs-${i}-0`).value, b = document.getElementById(`bs-${i}-1`).value; if (a !== "" || b !== "") s.push([a === "" ? "" : +a, b === "" ? "" : +b]); }
    const forfeit = document.getElementById("bs-ff").value || null;
    const time = document.getElementById("bs-time").value.trim(), court = document.getElementById("bs-court").value.trim();
    if (!forfeit && !C.scoreOf(s, null, brRules)) { document.getElementById("bs-err").textContent = "Score incomplet selon le format (" + formatRules(cur(), (spec.demi.includes(+v) || +v === spec.finale || +v === spec.third) ? "finals" : "bracket") + ")."; return; }
    const wasDone = r.status === "done";
    commit((d) => {
      const louisMode = Louis.usesLouis(d);
      d.bracket.formula = louisMode ? "louis" : "ffvolley";
      if (louisMode) d.bracket.louisLocked = true;
      d.bracket.results = d.bracket.results || {}; d.bracket.info = d.bracket.info || {};
      d.bracket.results[m] = { a: r.a, b: r.b, s, forfeit, doneAt: Date.now() };
      d.bracket.info[m] = { time, court, live: false, doneAt: Date.now() };
      if (Louis.usesLouis(d)) {
        if (court) Louis.setLouisTerrain(d, m, court);
        if (time) Louis.setLouisTime(d, m, time);
        const sa = document.getElementById("ls-a"), sb = document.getElementById("ls-b");
        const parse = (el) => { if (!el || !el.value) return null; const [kind, n] = el.value.split(":"); return { kind, n: Number(n) }; };
        if (sa && sa.value) Louis.setLouisSlot(d, m, "a", parse(sa));
        if (sb && sb.value) Louis.setLouisSlot(d, m, "b", parse(sb));
        const pick = document.querySelector("#ls-ref-pick input, #combo-ls-ref-pick, [data-combo='ls-ref-pick']");
        const pickVal = document.getElementById("ls-ref-pick") && (document.getElementById("ls-ref-pick").value || document.getElementById("ls-ref-pick").querySelector("input")?.value);
        const hidden = document.querySelector('#ls-ref-pick input[type="hidden"], #ls-ref-pick [name]');
        const teamPick = (hidden && hidden.value) || pickVal || "";
        if (teamPick) Louis.setLouisRefPick(d, m, teamPick);
        const ws = document.getElementById("ls-winsets"), pts = document.getElementById("ls-points");
        if ((ws && ws.value) || (pts && pts.value)) Louis.setLouisFormat(d, m, { winSets: Number(ws && ws.value) || undefined, points: Number(pts && pts.value) || undefined });
      }
    }, { undo: wasDone ? `M${m} corrigé` : `M${m}` });
    closeSheet();
  },
  "bm-clear": (v) => { closeSheet(); commit((d) => delete d.bracket.results[+v], { undo: `Score M${v} effacé` }); },
  print: (v) => { ui.print = v; render(); window.scrollTo(0, 0); setTimeout(() => window.print(), 400); },
  "print-now": () => window.print(),
  "print-close": () => { ui.print = null; render(); },
  publish: async () => {
    const url = `${location.origin}/#/r/${await encodeDoc(doc)}/classement`;
    const box = document.getElementById("publink");
    box.innerHTML = `<input readonly value="${esc(url)}" class="mt" id="publink-in"><div class="row mt"><button class="b sm" data-act="copylink">Copier le lien</button>${navigator.share ? `<button class="b sm sec" data-act="sharelink">Partager…</button>` : ""}<a class="b sm sec" href="${esc(url)}" target="_blank" rel="noopener">Ouvrir</a></div><p class="muted small">Lien de ${url.length} caractères, résultats à la date du ${new Date().toLocaleString("fr-FR")}.</p>`;
  },
  copylink: async () => { const v = document.getElementById("publink-in").value; try { await navigator.clipboard.writeText(v); toast("Lien copié"); } catch { document.getElementById("publink-in").select(); toast("Sélectionné : copie-le"); } },
  sharelink: () => navigator.share({ title: doc.meta.name, text: `Résultats : ${doc.meta.name}`, url: document.getElementById("publink-in").value }).catch(() => {}),
  export: () => {
    const blob = new Blob([JSON.stringify(doc, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `${(doc.meta.name || "tournoi").replace(/[^\p{L}\p{N}]+/gu, "-")}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};
function doArmed(key) {
  const [k, id] = key.split(":");
  if (k === "wipeall") {
    store.clearAll();
    doc = null; ui.page = "home"; ui.armed = null;
    if (location.pathname === "/orga" || location.hash.startsWith("#/t") || location.hash.startsWith("#/joueurs")) location.href = "/orga";
    else { annuaire.load(); render(); }
    toast("Étapes effacées. L'annuaire officiel a été rechargé.");
    return;
  }
  if (k === "deltour") { store.remove(doc.id); location.hash = "#/"; return; }
  if (k === "unpublish") {
    if (!getCode()) return toast("Enregistre le code organisateur pour retirer l'étape du direct");
    api("/" + encodeURIComponent(doc.id), { method: "DELETE" }).then(({ ok, status }) => {
      if (status === 401) { ui.cloud = "auth"; toast("Code refusé"); }
      else if (ok) toast("Étape retirée du direct");
      else toast("Impossible de retirer l'étape");
      render();
    }).catch(() => toast("Hors ligne"));
    return;
  }
  if (k === "delplayer") {
    const db = annuaire.load();
    delete db.players[id];
    db.userTouched = true; annuaire.save(db); return render();
  }
  if (k === "delinspair") return commit((d) => { const p = d.pairs[id]; const tid = p && p.teamId; deleteInscription(d, id); if (tid) resizeBracketPreserving(d); ui.editPair = null; }, { undo: "Retrait de paire" });
  if (k === "reuse-pairs") {
    const src = lastTournamentWithPairs(doc.id, ui.div);
    if (!src) return toast("Aucune étape précédente avec des paires");
    return commit((d) => {
      Object.keys(d.pairs || {}).forEach((pid) => deleteInscription(d, pid));
      const db = annuaire.load();
      let n = 0;
      C.pairsOf(src.view).forEach((p) => {
        if (p.a && p.b && db.players[p.a] && db.players[p.b]) {
          const err = addInscription(d, p.a, p.b, p.name);
          if (!err) n++;
        }
      });
      toast(n ? `${n} paire${n > 1 ? "s" : ""} reprise${n > 1 ? "s" : ""}` : "Aucune paire n'a pu être reprise");
    });
  }
  if (k === "delteam") return commit((d) => { removeTeamAndResize(d, id); }, { undo: "Retrait d'équipe" });
  if (k === "delpool") return commit((d) => { delete d.pools[id]; for (const t of Object.values(d.teams)) if (t.poolId === id) delete t.poolId; for (const [mid, m] of Object.entries(d.matches)) if (m.poolId === id) delete d.matches[mid]; });
  if (k === "regen") return commit((d) => regenPoolMatches(d, id));
  if (k === "genpools") {
    const teams = C.teamsOf(cur()), n = Math.max(1, ui.nPools || C.effectiveRules(cur()).nPools || Math.round(teams.length / (C.effectiveRules(cur()).poolTarget || 4)));
    const groups = C.snakePools(teams.map((t) => t.id), n, ui.mode || "snake");
    const courts = (ui.courts || "").split(",").map((s) => s.trim());
    return commit((d) => {
      d.pools = {}; d.matches = {};
      groups.forEach((ids, i) => { const pid = C.uid("p"); d.pools[pid] = { name: String(i + 1), court: courts[i] || "", order: i }; ids.forEach((tid, k) => { d.teams[tid].poolId = pid; d.teams[tid].poolOrder = k; }); regenPoolMatches(d, pid); });
      ui.tab = "poules"; history.replaceState(null, "", tabUrl("poules"));
    });
  }
  if (k === "seedpools") return commit((d) => { const o = C.crossPoolOrder(d), size = C.sizeOf(d); d.bracket.seeds = Array.from({ length: size }, (_, i) => o[i] || null); d.bracket.results = {}; });
  if (k === "seedorder") return commit((d) => { const o = C.teamsOf(d).map((t) => t.id), size = C.sizeOf(d); d.bracket.seeds = Array.from({ length: size }, (_, i) => o[i] || null); d.bracket.results = {}; });
  if (k === "seedinsc") return commit((d) => { const o = C.pairsOf(d).map((p) => p.teamId).filter((id) => d.teams[id]); const size = C.sizeOf(d); d.bracket.seeds = Array.from({ length: size }, (_, i) => o[i] || null); d.bracket.results = {}; });
  render();
}

document.addEventListener("change", (e) => {
  const el = e.target.closest("[data-act=access-sec]");
  if (!el) return;
  const k = el.dataset.v;
  if (!k) return;
  saveAccess({ sections: { [k]: !!el.checked } });
});
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  if (el.dataset.act === "access-sec") return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el.dataset.v, el); }
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.(".bx.click")) { e.preventDefault(); openMatchSheet(+e.target.dataset.v); }
  if (e.key === "Escape") closeSheet();
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest("form[data-form]"); if (!f) return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(f));
  if (f.dataset.form === "orgcode") {
    const code = (data.code || "").trim();
    if (!code) return toast("Entre le code organisateur");
    api("", { method: "POST", code }).then(({ ok, status }) => {
      if (ok) { setCode(code); ui.cloud = "ok"; ui.codeOk = true; toast("Code enregistré sur cet appareil"); fetchSite().then(() => { if (publicLocked()) route(); else route(); }); if (doc) schedulePush(); }
      else { ui.cloud = status === 401 ? "auth" : "err"; toast(status === 401 ? "Code refusé" : "Vérification impossible"); render(); }
    }).catch(() => { toast("Hors ligne : le code sera vérifié dès que le réseau revient"); setCode(code); ui.cloud = "offline"; render(); });
    return;
  }
  if (f.dataset.form === "create") {
    if (!data.name.trim()) return toast("Indique le nom de l'étape");
    const d = C.emptyDoc(C.uid("x"));
    const sets = +data.sets || 1;
    const rules = C.defaultRules(sets);
    Object.assign(d.meta, { name: data.name.trim(), date: data.date || "", place: (data.place || "").trim(), sets, rules });
    d.divisions.F.modalites = { ...rules, useTournament: true };
    d.divisions.M.modalites = { ...rules, useTournament: true };
    store.save(d); location.hash = `#/t/${d.id}/inscriptions/M`;
    if (getCode()) { doc = d; schedulePush(); }
  } else if (f.dataset.form === "modalites") {
    const tourneyRules = rulesFromForm(data, "t");
    const divRules = rulesFromForm(data, "d");
    const useT = !!data.useTournament;
    const copyBoth = !!data.copyBoth;
    commit((d) => {
      d.meta.name = (data.name || "").trim() || d.meta.name;
      d.meta.date = data.date || "";
      d.meta.place = (data.place || "").trim();
      d.meta.rules = { ...tourneyRules, useTournament: true };
      d.meta.sets = tourneyRules.winSetsPool === 2 ? 3 : 1;
      const applyTo = (view, rules, inherit) => {
        view.modalites = { ...rules, useTournament: inherit };
        const n = C.pairsOf(view).length || C.teamsOf(view).length;
        if (rules.nPools) ui.nPools = rules.nPools;
        else if (rules.poolTarget && n) ui.nPools = Math.max(1, Math.round(n / rules.poolTarget));
      };
      if (copyBoth) {
        applyTo(C.bindDoc(doc, "F"), tourneyRules, true);
        applyTo(C.bindDoc(doc, "M"), tourneyRules, true);
      } else if (useT) {
        applyTo(d, tourneyRules, true);
      } else {
        applyTo(d, divRules, false);
      }
    }, { undo: "Modalités" });
  } else if (f.dataset.form === "addteam") { addTeams([data.name]); setTimeout(() => document.querySelector('form[data-form="addteam"] input')?.focus(), 0); }
  else if (f.dataset.form === "bulk") addTeams(String(data.list).split(/\r?\n/));
  else if (f.dataset.form === "addpool") commit((d) => { const pid = C.uid("p"); d.pools[pid] = { name: data.name.trim(), court: (data.court || "").trim(), order: nextOrder(d.pools) }; });
  else if (f.dataset.form === "addplayer") {
    const nom = (data.nom || "").trim(), prenom = (data.prenom || "").trim();
    if (!nom && !prenom) return;
    const db = annuaire.load();
    const id = C.uid("p");
    db.players[id] = { id, nom, prenom, category: f.dataset.cat, flag: "" };
    db.userTouched = true; annuaire.save(db); render();
  } else if (f.dataset.form === "addinsc") {
    let err = null;
    commit((d) => {
      err = data.id ? updateInscription(d, data.id, data.a, data.b, data.name) : addInscription(d, data.a, data.b, data.name);
    }, { silent: true });
    if (err) return toast(err);
    ui.editPair = null;
    render();
  }
});
function readSets(kind, id) {
  const ins = [...document.querySelectorAll(`[data-ch="${kind}-set"][data-id="${id}"]`)];
  const sets = [];
  ins.forEach((i) => { const k = +i.dataset.i; sets[k] = sets[k] || ["", ""]; sets[k][+i.dataset.side] = i.value === "" ? "" : +i.value; });
  while (sets.length && sets[sets.length - 1][0] === "" && sets[sets.length - 1][1] === "") sets.pop();
  return sets;
}
document.addEventListener("change", (e) => {
  if (e.target.matches?.("[data-points]")) {
    const custom = e.target.value === "custom";
    const inp = e.target.parentElement?.querySelector("input[type=number]");
    if (inp) inp.hidden = !custom;
    return;
  }
  if (e.target.dataset?.ch === "mod-use") {
    e.target.closest("form")?.querySelector(".div-rules")?.classList.toggle("dim", e.target.checked);
    return;
  }
  const el = e.target, ch = el.dataset?.ch; if (!ch) return;
  const id = el.dataset.id;
  if (ch === "import") {
    const file = el.files[0]; if (!file) return;
    file.text().then((txt) => { const d = JSON.parse(txt); if (!d || !d.meta || !(d.teams || d.divisions)) throw new Error(); if (!d.id) d.id = C.uid("x"); if (store.load(d.id)) d.id = C.uid("x"); store.save(normalizeDoc(d)); location.hash = `#/t/${d.id}/inscriptions`; }).catch(() => toast("Fichier non reconnu"));
    return;
  }
  if (ch === "meta") return commit((d) => { d.meta[el.dataset.k] = el.dataset.k === "sets" ? +el.value : el.value; });
  if (ch === "team-name") return commit((d) => {
    if (!el.value.trim()) return;
    const name = el.value.trim().slice(0, 80);
    d.teams[id].name = name;
    const pid = d.teams[id].pairId;
    if (pid && d.pairs[pid]) d.pairs[pid].name = name;
  });
  if (ch === "nteams") {
    const v = el.value === "" ? null : Math.max(2, Math.min(32, +el.value || 0));
    return commit((d) => { d.bracket.nTeams = v; resizeBracketPreserving(d); }, { undo: "Taille du tableau" });
  }
  if (ch === "bsize") {
    const v = el.value === "8" || el.value === "16" || el.value === "32" ? +el.value : null;
    return commit((d) => { d.bracket.size = v; resizeBracketPreserving(d); }, { undo: "Taille du tableau" });
  }
  if (ch === "npools") { ui.nPools = Math.max(1, Math.min(12, +el.value || 1)); return render(); }
  if (ch === "courts") { ui.courts = el.value; return; }
  if (ch === "mode") { ui.mode = el.value; return render(); }
  if (ch === "pool-name") return commit((d) => { if (el.value.trim()) d.pools[id].name = el.value.trim(); });
  if (ch === "pool-court") return commit((d) => { d.pools[id].court = el.value.trim(); });
  if (ch === "pt-add") return el.value && commit((d) => { const t = d.teams[el.value]; t.poolId = id; t.poolOrder = C.poolTeams(d, id).length; });
  if (ch === "pm-set") {
    // passage automatique à la case suivante du même match : l'entrée « Annuler » n'est close qu'à la fin de la saisie
    const moving = ui._ptr && Date.now() - ui._ptr.t < 800 && ui._ptr.el !== el && ui._ptr.el.dataset.id === id && ui._ptr.el.dataset.ch === "pm-set";
    const done = !moving && C.scoreOf(readSets("pm", id), null, C.rulesOf(cur(), "pool"));
    return commit((d) => { d.matches[id].s = readSets("pm", id); if (C.scoreOf(d.matches[id].s, d.matches[id].forfeit, C.rulesOf(d, "pool"))) { d.matches[id].live = false; d.matches[id].doneAt = Date.now(); } }, done ? { undo: "Score de poule", undoKey: "pm-" + id } : { silent: true, undoKey: "pm-" + id });
  }
  if (ch === "pm-time") return commit((d) => { d.matches[id].time = el.value.trim(); }, { silent: true });
  if (ch === "pm-ff") return commit((d) => { d.matches[id].forfeit = el.value || null; });
  if (ch === "cd-n") {
    Conducteur.setCourtCount(doc, el.value);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); render();
    return;
  }
  if (ch === "cd-rename") {
    Conducteur.renameCourt(doc, Number(el.dataset.i), el.value);
    store.save(doc); ui.savedAt = Date.now(); schedulePush();
    return;
  }
  if (ch === "cd-gender") {
    Conducteur.setCourtGender(doc, el.dataset.court, el.value);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); render();
    return;
  }
  if (ch === "cd-7") {
    Conducteur.setCourt7(doc, el.checked);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); render();
    return;
  }
  if (ch === "plan-file") {
    const file = el.files && el.files[0];
    el.value = "";
    if (file) ingestPlanFile(file);
    return;
  }
  if (ch === "stats-q") { ui.statsQ = el.value; render(); return; }
  if (ch === "h2h-a") { ui.h2hA = el.value; render(); return; }
  if (ch === "h2h-b") { ui.h2hB = el.value; render(); return; }
  if (ch === "plan-start") return commit((d) => { Estime.setPlanning(d, { start: el.value }); });
  if (ch === "plan-dur") return commit((d) => { Estime.setPlanning(d, { durationMin: Math.max(10, Math.min(90, +el.value || 30)) }); });
  if (ch === "plan-finals") return commit((d) => { Estime.setPlanning(d, { finals: el.value }); });
  if (ch === "plan-pool") return commit((d) => { Estime.setPlanning(d, { poolStart: el.value }); });
  if (ch === "plan-auto") return commit((d) => { Estime.setPlanning(d, { auto: el.checked }); });
  if (ch === "plan-match") {
    const div = el.dataset.div === "F" ? "F" : "M";
    const mid = el.dataset.id;
    return commit((d) => {
      Estime.setPlanning(d, {});
      const o = { ...((d.meta.planning && d.meta.planning.overrides) || {}) };
      const k = div + ":" + mid;
      if (String(el.value || "").trim()) o[k] = el.value.trim();
      else delete o[k];
      d.meta.planning.overrides = o;
    }, { silent: true });
  }
  if (ch === "seed") {
    pushUndo("Tête de série");
    let gone = [];
    commit((d) => {
      const size = Math.max(C.sizeOf(d), Louis.usesLouis(d) ? Louis.louisCapacity(d) : 0);
      d.bracket.seeds = Array.from({ length: size }, (_, i) => (d.bracket.seeds || [])[i] || null);
      d.bracket.seeds[+el.dataset.i] = el.value || null;
      gone = C.pruneStaleResults(d);
    });
    toast(gone.length ? `Tête de série modifiée · ${gone.length} score${gone.length > 1 ? "s" : ""} devenu${gone.length > 1 ? "s" : ""} caduc${gone.length > 1 ? "s" : ""} effacé${gone.length > 1 ? "s" : ""} (M${gone.sort((a, b) => a - b).join(", M")})` : "Tête de série modifiée", { label: "Annuler", fn: undoLast });
    return;
  }
  if (ch === "bformula") {
    const v = el.value === "ffvolley" ? "ffvolley" : "louis";
    const had = Object.keys(cur().bracket.results || {}).length;
    pushUndo("Formule du tableau");
    commit((d) => {
      if ((d.bracket.formula || "louis") !== v) d.bracket.results = {};
      d.bracket.formula = v; d.bracket.louisLocked = false;
      if (v === "ffvolley") { const size = C.sizeOf(d); const s = (d.bracket.seeds || []).filter((x) => x && d.teams[x]); const o = C.teamsOf(d).map((x) => x.id).filter((id) => !s.includes(id)); const all = s.concat(o); d.bracket.seeds = Array.from({ length: size }, (_, i) => all[i] || null); }
    });
    toast(`Formule : ${v === "ffvolley" ? "tableau généré (8 à 32 places)" : "feuille de Louis"}${had ? " · scores du tableau à ressaisir" : ""}`, { label: "Annuler", fn: undoLast });
    return;
  }
});

document.addEventListener("focusin", (e) => {
  const q = e.target.closest?.(".combo-q");
  if (q) comboOpen(q.closest(".combo"), false);
});
document.addEventListener("input", (e) => {
  if (e.target.id === "annuaire-q") { filterAnnuaire(e.target.value); return; }
  if (e.target.dataset && e.target.dataset.ch === "stats-q") { ui.statsQ = e.target.value; render(); return; }
  const q = e.target.closest?.(".combo-q");
  if (!q) return;
  const combo = q.closest(".combo");
  if (!combo.classList.contains("open")) comboOpen(combo, true);
  else comboFilter(combo, q.value);
});
// Corriger au pouce : toucher une case de score sélectionne son contenu, la frappe le remplace
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (el.matches?.("input.num") && el.value) setTimeout(() => { try { if (document.activeElement === el) el.select(); } catch {} }, 0);
});
// Saisie de score au pouce : 2 chiffres → case suivante ; Entrée sur la fiche → Valider
function scoreInputsOf(el) {
  const box = el.closest(".sheet-in") || el.closest(".pm");
  return box ? [...box.querySelectorAll("input.num[id^='bs-'], input.num[data-ch$='-set']")].filter((x) => !x.disabled) : [];
}
document.addEventListener("input", (e) => {
  const el = e.target;
  if (!el.matches?.("input.num[id^='bs-'], input.num[data-ch$='-set']")) return;
  if (String(el.value).length < 2) return;
  const list = scoreInputsOf(el), i = list.indexOf(el);
  if (i >= 0 && i < list.length - 1) { ui._ptr = { el: list[i + 1], t: Date.now() }; list[i + 1].focus(); } // la case suivante se sélectionne : la frappe remplace (correction)
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || !e.target.matches?.("input.num[id^='bs-']")) return;
  const list = scoreInputsOf(e.target), i = list.indexOf(e.target);
  e.preventDefault();
  const nextEmpty = list.slice(i + 1).find((x) => !x.value);
  if (nextEmpty) nextEmpty.focus();
  else document.querySelector(".sheet [data-act=bm-save], .sheet [data-act=e4-save]")?.click();
});
// Clavier mobile : la fiche reste au-dessus du clavier (iOS ne redimensionne pas la page)
if (window.visualViewport) {
  const fitSheet = () => {
    const s = document.getElementById("sheet"); if (!s) return;
    const vv = window.visualViewport;
    const hidden = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    s.style.bottom = hidden ? hidden + "px" : "";
    s.style.maxHeight = hidden ? Math.round(vv.height * 0.94) + "px" : "";
  };
  window.visualViewport.addEventListener("resize", fitSheet);
  window.visualViewport.addEventListener("scroll", fitSheet);
}
document.addEventListener("keydown", (e) => {
  const q = e.target.closest?.(".combo-q");
  if (!q) return;
  const combo = q.closest(".combo");
  if (e.key === "ArrowDown") { e.preventDefault(); if (!combo.classList.contains("open")) comboOpen(combo, true); else comboMove(combo, 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); if (!combo.classList.contains("open")) comboOpen(combo, true); else comboMove(combo, -1); }
  else if (e.key === "Enter") {
    const on = combo.querySelector("[role=option].on:not([hidden])");
    if (combo.classList.contains("open") && on) { e.preventDefault(); comboPick(combo, on); }
  } else if (e.key === "Escape") { e.preventDefault(); comboClose(combo, true); }
  else if (e.key === "Tab") comboClose(combo, true);
});
document.addEventListener("pointerdown", (e) => {
  const li = e.target.closest?.(".combo-list [role=option]");
  if (li) { e.preventDefault(); comboPick(li.closest(".combo"), li); return; }
  const combo = e.target.closest?.(".combo");
  document.querySelectorAll(".combo.open").forEach((c) => { if (c !== combo) comboClose(c, true); });
});

route();

// Hors réseau : l'application reste ouvrable après un rechargement (voir sw.js)
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1" || location.hostname === "localhost")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
