// Looks for private information in the repository, or in a folder given as an argument. A hit fails the build.
// Extra terms (names, private folders) come from the PRIVACY_TERMS environment variable, one per line,
// so that the terms themselves are never published here. A term is never printed. On GitHub, where others can read the
// log, not even its place is: run the scan on your own computer to see it.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.argv[2] || path.join(import.meta.dirname, ".."));
const SKIP = new Set([".git", "node_modules", "dist"]); // at the top only
const OTHERS = new Set(["LICENSE", "LICENSE.txt", "THIRD-PARTY-NOTICES.txt", "package-lock.json", "vendor/jszip.min.js", "vendor/pptxgen.min.js"]); // names of other people belong here: only the extra terms are looked for
const PICTURES = /\.(png|jpe?g|ico)$/i, PHOTO_DETAILS = ["Exif\0\0", "eXIf", "http://ns.adobe.com/xap/1.0/", "Photoshop 3.0\0"];
const ALLOWED_EMAIL = /^(info@sagai\.com\.au|[\w.+-]+@example\.com)$/i;
const RULES = [
  ["an email address", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (m) => !ALLOWED_EMAIL.test(m) && !/\.(png|svg|js)$/i.test(m) && !/@\d[\d.]*$/.test(m)],
  ["a Windows user folder", /[A-Z]:\\+Users\\+(?!Public)[^\\\s"'`]+/gi],
  ["a Mac or Linux user folder", /\/(?:home|Users)\/[\w.-]+/g],
  ["a drive path", /\b[D-Z]:\\+\w+/g],
  ["a key or token", /\b(?:gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|sk-[\w-]{20,})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
];
const terms = (process.env.PRIVACY_TERMS || "").split(/\r?\n/).map(t => t.trim()).filter(t => t.length > 2).sort((a, b) => b.length - a.length);
const hide = (s) => terms.reduce((out, t) => out.replace(new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), () => "***"), s);
const hits = [], onGitHub = !!process.env.GITHUB_ACTIONS;
const term = (where) => hits.push(onGitHub ? "a private term (run the scan on your own computer to see where)" : `${where}: a private term`);
let count = 0;
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (dir === ROOT && SKIP.has(e.name)) continue;
    const f = path.join(dir, e.name), real = path.relative(ROOT, f).split(path.sep).join("/"), rel = hide(real);
    if (terms.some(t => e.name.toLowerCase().includes(t.toLowerCase()))) term(`${rel}, in the name`);
    if (e.isDirectory()) { walk(f); continue; }
    count++;
    const buf = fs.readFileSync(f), text = buf.toString("utf8"), binary = buf.includes(0);
    const low = binary ? [buf.toString("latin1").toLowerCase(), buf.toString("utf16le").toLowerCase()] : null;
    if (binary) {
      if (terms.some(t => low.some(b => b.includes(t.toLowerCase())))) term(rel);
      if (!PICTURES.test(real)) hits.push(`${rel}: a file that can't be read as text`);
      if (PHOTO_DETAILS.some(d => buf.includes(d, 0, "latin1"))) hits.push(`${rel}: a picture with photo details inside (place, camera or author)`);
      continue;
    }
    text.split("\n").forEach((line, i) => {
      if (!OTHERS.has(real)) for (const [what, re, test] of RULES) for (const m of line.match(re) || []) if (!test || test(m)) hits.push(`${rel}:${i + 1}: ${what}`);
      if (terms.some(t => line.toLowerCase().includes(t.toLowerCase()))) term(`${rel}:${i + 1}`);
    });
  }
})(ROOT);
if (hits.length) { console.error("Private information found:\n  " + [...new Set(hits)].join("\n  ")); process.exit(1); }
console.log(`Privacy scan: ${count} files, nothing found (${terms.length} extra terms).`);
if (!terms.length) console.log(`${onGitHub ? "::warning::" : ""}No extra terms were given, so names were not looked for. Set PRIVACY_TERMS, one term per line.`);
