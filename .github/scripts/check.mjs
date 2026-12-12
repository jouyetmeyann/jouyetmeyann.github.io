// Vérifications du site LMBV, lancées par le workflow .github/workflows/check.yml et par le hook .githooks/pre-commit.
// Usage : node .github/scripts/check.mjs
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root }).toString().split("\0").filter(Boolean)
  .filter((f) => existsSync(path.join(root, f)));
const errors = [];
const warnings = [];

// 1. Syntaxe des fichiers JavaScript
const scripts = tracked.filter((f) => /\.(m?js)$/.test(f));
for (const f of scripts) {
  try {
    execFileSync(process.execPath, ["--check", f], { cwd: root, stdio: "pipe" });
  } catch (e) {
    errors.push(`Syntaxe : ${f}\n${String(e.stderr || e.message).trim()}`);
  }
}
console.log(`Syntaxe : ${scripts.length} fichiers JS/MJS vérifiés.`);

// 2. Tiret cadratin (U+2014) dans le texte visible des pages HTML
const EMDASH = "\u2014";
function visibleText(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&mdash;|&#8212;|&#x2014;/gi, EMDASH);
}
const htmlFiles = tracked.filter((f) => /\.html?$/.test(f));
for (const f of htmlFiles) {
  const html = readFileSync(path.join(root, f), "utf8");
  const body = html.replace(/<title\b[\s\S]*?<\/title>/gi, " ");
  if (visibleText(body).includes(EMDASH)) errors.push(`Tiret cadratin dans le texte visible de ${f}.`);
  const title = (html.match(/<title\b[\s\S]*?<\/title>/i) || [""])[0];
  if (visibleText(title).includes(EMDASH)) warnings.push(`Tiret cadratin dans le titre d'onglet de ${f} (à corriger quand le fichier pourra être modifié).`);
}
console.log(`Tiret cadratin : ${htmlFiles.length} pages HTML vérifiées.`);

// 3. Liens internes vers des fichiers
const TEXT = /\.(html?|css|m?js|webmanifest|svg)$/;
const refs = [];
function addRef(from, raw) {
  if (!raw) return;
  let u = raw.trim();
  if (/^(https?:|mailto:|tel:|data:|blob:|javascript:|#|\/\/)/i.test(u)) return;
  if (u.includes("${")) return;
  u = u.split("#")[0].split("?")[0];
  if (!u) return;
  let target;
  if (u.startsWith("/")) target = u.slice(1);
  else target = path.posix.normalize(path.posix.join(path.posix.dirname(from), u));
  try { target = decodeURIComponent(target); } catch {}
  refs.push({ from, raw, target });
}
for (const f of tracked) {
  if (!TEXT.test(f)) continue;
  const t = readFileSync(path.join(root, f), "utf8");
  if (/\.html?$/.test(f) || f.endsWith(".webmanifest")) {
    for (const m of t.matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)) addRef(f, m[1]);
    for (const m of t.matchAll(/"src"\s*:\s*"([^"]+)"/g)) addRef(f, m[1]);
  }
  if (f.endsWith(".css")) {
    for (const m of t.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) addRef(f, m[1]);
  }
  if (/\.(m?js)$/.test(f)) {
    for (const m of t.matchAll(/\b(?:import|export)\b[^"';]*?\bfrom\s*["']([^"']+)["']/g)) addRef(f, m[1]);
    for (const m of t.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g)) addRef(f, m[1]);
    // Chemins absolus de fichiers cités entre guillemets (cache du service worker, images, agenda).
    for (const m of t.matchAll(/["'`](\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]{2,12})["'`]/g)) addRef(f, m[1]);
  }
}
let checkedLinks = 0;
for (const r of refs) {
  // Une adresse sans extension est une route de l'application (ex. /etape-4), servie par 404.html.
  if (!path.posix.extname(r.target)) continue;
  checkedLinks++;
  const p = path.join(root, r.target);
  if (!(existsSync(p) && statSync(p).isFile())) warnings.push(`Lien interne introuvable : ${r.raw} (dans ${r.from}).`);
}
console.log(`Liens internes : ${checkedLinks} références de fichiers vérifiées.`);

// 4. Code organisateur : aucun fichier ne doit le contenir.
// Seule une empreinte SHA-256 est enregistrée ici, jamais le code lui-même.
const SECRET_LEN = 19;
const SECRET_HASHES = new Set([
  "5a880e6742134e34bc954890c3edaf479829c983d7239d5a463d6e46974f06dd",
  "212007f48fbb1c7b6a55545011e81106e52875391c461ee9a9f5875e9bfe5352",
]);
const sha = (s) => createHash("sha256").update(s, "utf8").digest("hex");
function containsSecret(text) {
  const variants = [text, text.toLowerCase()];
  try { variants.push(decodeURIComponent(text)); } catch {}
  for (const v of variants) {
    for (let i = 0; i + SECRET_LEN <= v.length; i++) {
      const w = v.slice(i, i + SECRET_LEN);
      if (SECRET_HASHES.has(sha(w)) || SECRET_HASHES.has(sha(w.toLowerCase()))) return true;
    }
  }
  return false;
}
let scanned = 0;
for (const f of tracked) {
  const buf = readFileSync(path.join(root, f));
  if (buf.includes(0)) continue;
  scanned++;
  if (containsSecret(buf.toString("utf8"))) errors.push(`Secret détecté dans ${f} : retirer le code organisateur avant de publier.`);
}
// Le message du dernier commit compte aussi.
try {
  const msg = execFileSync("git", ["log", "-1", "--format=%B"], { cwd: root }).toString();
  if (containsSecret(msg)) errors.push("Secret détecté dans le message du dernier commit.");
} catch {}
console.log(`Secret : ${scanned} fichiers vérifiés.`);

for (const w of warnings) console.log(`Avertissement : ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`Erreur : ${e}`);
  console.error(`${errors.length} erreur(s).`);
  process.exit(1);
}
console.log("Toutes les vérifications passent.");
