import { PLAN_WEBP } from "./plan-site-img.mjs";
/** Plan de la Plage du Coin et pastilles cliquables des terrains. */
export const DEFAULT_PLAN_SRC = PLAN_WEBP;

/** Pourcentages sur le visuel (terrains 6-3-2-1, Sportive, 4-5 ; 7 optionnel à gauche de 6 ; mer en bas). */
export const DEFAULT_HOTSPOTS = [
  { id: "7", kind: "court", left: 0.78, top: 54.68, width: 12.17, height: 13.3, optional: true },
  { id: "6", kind: "court", left: 16.65, top: 54.68, width: 13.15, height: 13.3 },
  { id: "3", kind: "court", left: 36.08, top: 40.36, width: 6.72, height: 27.4 },
  { id: "2", kind: "court", left: 45.86, top: 40.36, width: 6.77, height: 27.4 },
  { id: "1", kind: "court", left: 55.79, top: 40.36, width: 6.77, height: 27.4 },
  { id: "Sportive", kind: "zone", left: 66.11, top: 48.48, width: 6.43, height: 9.02 },
  { id: "4", kind: "court", left: 73.42, top: 54.68, width: 10.95, height: 13.3 },
  { id: "5", kind: "court", left: 86.71, top: 54.68, width: 10.91, height: 13.3 },
];

export const DEFAULT_COURTS = ["1", "2", "3", "4", "5", "6"];
export const DEFAULT_COURT_GENDER = { "1": "M", "2": "M", "3": "M", "4": "F", "5": "F", "6": "F" };
export const FINAL_COURTS = { final: "1", petite: "4" };

export function genderLabel(g) {
  if (g === "M") return "H";
  if (g === "F") return "F";
  return "H/F";
}

export function planHotspots(plan, { includeOptional7 = true } = {}) {
  const list = (plan && Array.isArray(plan.hotspots) && plan.hotspots.length) ? plan.hotspots : DEFAULT_HOTSPOTS;
  return list.filter((h) => h.id !== "7" || includeOptional7);
}

export function defaultPlan() {
  return { src: DEFAULT_PLAN_SRC, hotspots: DEFAULT_HOTSPOTS, custom: false };
}
