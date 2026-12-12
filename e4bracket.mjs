/** Tableau final de l'étape 4 (12 équipes, double élimination, M1 à M20, finale et petite finale).
 * Les cases se remplissent seules : places issues du classement des poules, puis vainqueurs et perdants.
 * Pour changer le format (par exemple la finale), modifier la liste BRACKET de etape4.mjs : tout le reste suit. */
import * as C from "./core.mjs";
import { BRACKET } from "./etape4.mjs";

export const isE4 = (d) => !!(d && d.meta && d.meta.customBracket === "etape4");

const numOf = (id) => (id === "Finale" ? 21 : id === "Petite finale" ? 22 : Number(String(id).slice(1)));
export const E4_MATCHES = BRACKET.map((m) => ({ ...m, n: numOf(m.id) }));
export const e4Def = (n) => E4_MATCHES.find((m) => m.n === Number(n)) || null;
export const e4Phase = (n) => (Number(n) >= 19 ? "finals" : "bracket");
export function e4Label(n) {
  const m = e4Def(n);
  if (!m) return "M" + n;
  return m.label === "Finale" || m.label === "Petite finale" ? m.label : "M" + m.n;
}
export function e4Title(n) {
  const m = e4Def(n);
  if (!m) return "M" + n;
  return m.label && m.label !== "Finale" && m.label !== "Petite finale" ? "M" + m.n + " · " + m.label : e4Label(n);
}
export function slotLabel(x) {
  if (x.k === "p") return "Place " + x.n;
  return (x.k === "g" ? "Gagnant M" : "Perdant M") + x.n;
}

export function poolsComplete(d) {
  const ps = C.poolsOf(d);
  return ps.length > 0 && ps.every((p) => C.poolDone(d, p.id));
}
/** Classement issu des poules (1ers, puis 2es...) : victoires, ratio de points, confrontation directe. Null tant que les poules ne sont pas finies. */
export function placeOrder(d) {
  return poolsComplete(d) ? C.crossPoolOrder(d) : null;
}

export function resolveE4(d) {
  const order = placeOrder(d);
  const stored = (d.bracket && d.bracket.e4res) || {};
  const info = (d.bracket && d.bracket.info) || {};
  const res = {};
  const pick = (x) => {
    if (x.k === "p") return order ? (order[x.n - 1] || null) : null;
    const r = res[x.n];
    if (!r || r.status !== "done") return null;
    return x.k === "g" ? r.winner : r.loser;
  };
  for (const m of E4_MATCHES) {
    const a = pick(m.a), b = pick(m.b);
    const inf = info[m.n] || {};
    const o = { n: m.n, id: m.id, a, b, status: "pending", winner: null, loser: null, s: null, forfeit: null, live: false, stale: false, court: inf.court || "", time: m.time, doneAt: 0 };
    if (a && b) {
      o.status = "ready";
      const sv = stored[m.n];
      if (sv) {
        if (sv.a === a && sv.b === b) {
          const sc = C.scoreOf(sv.s, sv.forfeit, C.rulesOf(d, e4Phase(m.n)));
          if (sc) {
            o.status = "done";
            o.winner = sc.winner === "A" ? a : b;
            o.loser = sc.winner === "A" ? b : a;
            o.s = sv.s || [];
            o.forfeit = sv.forfeit || null;
            o.doneAt = sv.doneAt || 0;
          }
        } else o.stale = true;
      }
      if (o.status === "ready" && inf.live) o.live = true;
    }
    res[m.n] = o;
  }
  return { res, order, complete: !!order };
}

export function setE4Result(d, n, a, b, s, forfeit) {
  d.bracket.e4res = d.bracket.e4res || {};
  d.bracket.e4res[n] = { a, b, s: s || [], forfeit: forfeit || null, doneAt: Date.now() };
  d.bracket.info = d.bracket.info || {};
  const inf = d.bracket.info[n] || (d.bracket.info[n] = {});
  inf.live = false; inf.doneAt = Date.now();
}
export function clearE4Result(d, n) {
  if (d.bracket.e4res) delete d.bracket.e4res[n];
  if (d.bracket.info && d.bracket.info[n]) { d.bracket.info[n].live = false; delete d.bracket.info[n].doneAt; }
}

/** Podium d'après la finale et la petite finale. */
export function podium(res) {
  const f = res[21], p = res[22];
  return [
    { place: 1, id: f && f.status === "done" ? f.winner : null },
    { place: 2, id: f && f.status === "done" ? f.loser : null },
    { place: 3, id: p && p.status === "done" ? p.winner : null },
    { place: 4, id: p && p.status === "done" ? p.loser : null },
  ];
}
