[... earlier output omitted: 2418 lines, 174858 characters dropped from the start ...]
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
  const seedEditor = readOnly ? "" : `<div class="card"><h2>Têtes de série — tableau de Louis (${sheet === "M" ? "hommes, 13 places, exempts 1-2-3" : "femmes, 14 places, exempts 1-2"})</h2>
    <p class="muted small">${nAuto ? `${nAuto} paire${nAuto > 1 ? "s" : ""} inscrite${nAuto > 1 ? "s" : ""}` : "Aucune paire inscrite pour l'instant"}. Les têtes de série suivent le classement global à l'issue des poules (tous les 1ers, puis les 2es…). Si une tête manque, elle est exemptée. Chaque case, l'arbitre, le terrain (T), l'heure et le format restent modifiables.</p>
    ${formulaPicker()}
    <details class="mt" data-keep-open="seeds-louis" ${seeds.slice(0, nSeeds).some(Boolean) ? "" : "open"}><summary>Têtes de série (1 à ${nSeeds}) — ${seeds.slice(0, nSeeds).filter(Boolean).length} placée${seeds.slice(0, nSeeds).filter(Boolean).length > 1 ? "s" : ""}</summary>
    <div class="row">${armBtnIf(seeds.some(Boolean) && Object.keys(d.bracket.results || {}).length, "seedpools", "Remplir depuis les poules", "Les résultats du tableau seront à ressaisir. Confirmer ?")}
      ${armBtnIf(seeds.some(Boolean) && Object.keys(d.bracket.results || {}).length, "seedorder", "Remplir depuis l'ordre des équipes", "Confirmer ?")}
      ${armBtnIf(seeds.some(Boolean) && Object.keys(d.bracket.results || {}).length, "seedinsc", "Remplir depuis les inscriptions", "Confirmer ?")}</div>
    <p class="muted small">Changer une tête efface les scores devenus caducs (bouton Annuler juste après).</p>
    <div class="seedgrid">${Array.from({ length: nSeeds }, (_, i) => `<label><b>(${i + 1})</b></label>${comboHTML({ dataCh: "seed", attrs: `data-i="${i}"`, value: seeds[i] || "", blank: "— exempt —", placeholder: "Rechercher une équipe…", options: teams.map((t) => ({ value: t.id, label: t.name, search: t.name, disabled: used.has(t.id) && seeds[i] !== t.id })) })}`).join("")}</div>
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
  return { text: written || "—", kind: "ph", written };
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
    <div class="two"><div><label class="f">Case A (écrit : ${esc(ea.written || "—")})</label>${slotSelect("a", ea.slot)}</div>
    <div><label class="f">Case B (écrit : ${esc(eb.written || "—")})</label>${slotSelect("b", eb.slot)}</div></div>
    <label class="f">Arbitre</label>
    <input id="ls-ref-written" value="${esc((er.ref && er.ref.written) || "")}" placeholder="Libellé (PM4, poule 1…)">
    <label class="f">Équipe arbitre (si déjà connue)</label>
    ${comboHTML({ id: "ls-ref-pick", value: er.pick || "", blank: "— pas encore choisi —", placeholder: "Choisir l'équipe qui siffle…", options: C.teamsOf(d).map((t) => ({ value: t.id, label: t.name, search: t.name })) })}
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
    <p class="cd-call-vs"><span>${esc(a)}</span><span class="cd-call-x">contre</span><span>${esc(b)}</span></p>
    ${ref ? `<p class="cd-call-ref">Arbitrage : ${esc(ref)}</p>` : ""}
  </div>`;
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
    if (c.state === "free") {
      return `<article class="cd-court free ${c.optional ? "optional" : ""}" id="cd-court-${esc(c.court)}"><h3>Terrain ${esc(c.court)} <span class="muted">${c.optional ? "optionnel · " : ""}${g}</span></h3><p class="ok-msg">Libre</p>${gNote}
        ${prop.launchable ? `<button class="b" data-act="cd-launch" data-key="${esc(prop.launchable.key)}" data-court="${esc(c.court)}">Lancer ${esc(prop.launchable.label)} ici</button>` : ""}</article>`;
    }
    const it = c.item;
    return `<article class="cd-court live ${c.optional ? "optional" : ""}" id="cd-court-${esc(c.court)}"><h3>Terrain ${esc(c.court)} <span class="muted">${c.optional ? "optionnel · " : ""}${g}</span></h3>
      <p><span class="pulse"></span> <b>En cours</b> — ${esc(Conducteur.describeItem(doc, it))}</p>
      <div class="row mt"><button class="b" data-act="cd-finish" data-court="${esc(c.court)}">Terminé</button></div>
    </article>`;
  }).join("");
  const queue = upcoming.map((it, i) => {
    const blocked = Conducteur.whyBlocked(doc, it);
    const first = i === 0;
    return `<li class="${blocked ? "blocked" : "ok"} ${first ? "next" : ""}">
      <div><b>${esc(it.label)}</b> <span class="muted">${it.div === "F" ? "F" : "H"}</span><br>
      <span class="small">${esc(Conducteur.describeItem(doc, it))}${it.court ? " · Terrain " + esc(it.court) : ""}${(() => { const est = Estime.estimateForItem(estMap, it); const lab = etaText(est); return lab ? ` · <span class="eta">${esc(lab)}</span>` : ""; })()}</span>
      ${blocked ? `<br><span class="warn small">${esc(blocked)}</span>` : ""}</div>
      ${blocked ? "" : `<button class="b sm" data-act="cd-launch" data-key="${esc(it.key)}">${first ? "Lancer" : "Lancer (option)"}</button>`}
    </li>`;
  }).join("") || "<li>Tous les matchs sont lancés ou terminés.</li>";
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
  return `${renderCdAlert()}
  <div class="card cd-call-card"><h2>Annonce au micro</h2>
    <p class="muted small">À l'annonce : les prénoms (initiale du nom si le prénom est en double dans le tableau). Les classements officiels restent en nom + prénom.</p>
    ${snap.filter((c) => c.state === "live").map((c) => callPanel(c.item, { kicker: "En cours", court: c.court, live: true })).join("")}
    ${prop.launchable ? callPanel(prop.launchable, { kicker: "Prochain appel", court: (Conducteur.suggestCourt(doc, prop.launchable) || "") }) : (snap.some((c) => c.state === "live") ? "" : `<p class="muted">Aucun match à annoncer pour le moment.</p>`)}
  </div>
  <div class="cd-courts">${courts}</div>
  <div class="card"><h2>Prochain dans l'ordre</h2>
    ${prop.strict ? `<p>${esc(Conducteur.describeItem(doc, prop.strict))}</p>${prop.blockedReason ? `<p class="warn">${esc(prop.blockedReason)}</p>` : `<p class="ok-msg">Prêt à lancer.</p>`}` : `<p>Plus rien à lancer.</p>`}
    ${prop.launchable && prop.strict && prop.launchable.key !== prop.strict.key ? `<p>Option : lancer ${esc(Conducteur.describeItem(doc, prop.launchable))} (premier match lançable).</p>` : ""}
    ${otherFree.length && prop.launchable ? `<p>Aussi libre : ${otherFree.map((s) => "terrain " + s.court + " (prévu " + (s.gender === "F" ? "F" : "H") + ")").join(", ")} — tu peux y lancer ce match.</p>` : ""}
  </div>
  <div class="card"><h2>File d'attente</h2>
    <ul class="cd-queue">${queue}</ul>
  </div>
  <details class="card cd-settings" data-keep-open="cd-settings"><summary><h2>Réglages des terrains et du plan</h2></summary>
    <p class="muted small">Défaut : terrains 1-2-3 hommes, 4-5-6 femmes. Tu peux lancer tout match sur tout terrain libre — les suggestions seulement guident (y compris un terrain de l'autre tableau s'il est libre). Finales et petites finales : terrains 1 et 4 (contre-jour), modifiables. File : poules F puis H, puis M1 F, M1 H… Alertes « terrain libre » : locales, sur cet appareil.</p>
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
      const extra = m.type === "values" || m.type === "total" ? ` — officiel ${m.expectedTotal} / calculé ${m.gotTotal}` : m.type === "missing" ? " — au PDF officiel, absent du recalcul" : m.type === "extra" ? " — au recalcul seulement" : "";
      return `<li>${esc(m.pair || JSON.stringify(m))}${esc(extra)}</li>`;
    }).join("");
    return `<div><h3>${div === "F" ? "Féminin" : "Masculin"}</h3>
      <p class="muted small">Le site affiche le PDF officiel tel quel. Le recalcul ci-dessous est seulement un contrôle.</p>
      ${official ? `<p>Officiel affiché : <b>${esc(official.title)}</b> (${(official.rows || []).length} binômes).</p>` : `<p>Pas de général officiel chargé.</p>`}
      <p>Recalcul d'après les ${etapes.length} étape${etapes.length > 1 ? "s" : ""} officielles : ${(computed.rows || []).length} binômes.</p>
      ${diffs ? `<ul class="muted small">${diffs}</ul>` : `<p class="ok-msg">Pas d'écart listé entre le PDF officiel et le recalcul (hors corrections déjà notées sur le PDF).</p>`}
    </div>`;
  }).join("");
  return `<div class="card"><h2>Classement général — contrôle</h2>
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
  "pm-live": (_, el) => commit((d) => { const m = d.matches[el.dataset.id]; if (m) m.live = !m.live; }),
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
    const res = Conducteur.launchMatch(doc, item, el.dataset.court || Conducteur.suggestCourt(doc, item));
    if (!res.ok) return toast(res.error);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); ui.cdAlert = null;
    toast(`${item.label} lancé sur le terrain ${res.court}`);
    render();
  },
  "cd-finish": (_, el) => {
    const res = Conducteur.finishOnCourt(doc, el.dataset.court);
    if (!res.ok) return toast(res.error);
    if (res.alert) fireConducteurAlert(res.alert);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); render();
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
    const prop = Conducteur.nextProposal(doc);
    if (!prop.launchable) return highlightCourt(court);
    const res = Conducteur.launchMatch(doc, prop.launchable, court);
    if (!res.ok) return toast(res.error);
    store.save(doc); ui.savedAt = Date.now(); schedulePush(); ui.cdAlert = null;
    toast(`${prop.launchable.label} lancé sur le terrain ${res.court}`);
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
  sharelink: () => navigator.share({ title: doc.meta.name, text: `Résultats — ${doc.meta.name}`, url: document.getElementById("publink-in").value }).catch(() => {}),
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
  else document.querySelector(".sheet [data-act=bm-save]")?.click();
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
