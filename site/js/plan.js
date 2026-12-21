// The rules for photos: month names, sharpness, look-alikes and which photo goes in which frame.
export const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
// "01 January" to "12 December"; month -1 is the Library: photos not given a month yet
export const LIBRARY = "Library";
export const folderName = (m) => (m === -1 ? LIBRARY : `${String(m + 1).padStart(2, "0")} ${MONTHS[m]}`);
// Frame sizes in inches (must match build.js): big on top, two small below
export const FRAMES = [
  { key: "big", label: "Big frame", w: 5.3, h: 3.35 },
  { key: "small1", label: "Small frame, left", w: 2.59, h: 1.95 },
  { key: "small2", label: "Small frame, right", w: 2.59, h: 1.95 },
];
// Crop choices, plus two "whole photo" choices that shrink the photo to fit and fill the rest
export const FOCUS = ["smart", "centre", "top", "bottom", "left", "right", "fit-blur", "fit-white"];
export const STYLES = ["straight", "prints", "scrapbook"];
const MAX_COMPARE = 5000, MAX_PAIRS = 300; // look-alikes: photos compared and pairs shown

// "beach.jpg" becomes "beach (2).jpg" when the name is taken
export function uniqueName(taken, name) {
  const dot = name.lastIndexOf("."), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
  let n = 1, out = name;
  while (taken.has(out)) out = `${stem} (${++n})${ext}`;
  return out;
}

// Print resolution, and how much of the photo the frame cuts away
export function fit(w, h, frame) {
  const fa = frame.w / frame.h, ia = w / h;
  return { ppi: Math.round(Math.min(w / frame.w, h / frame.h)), cut: Math.round((1 - (ia > fa ? fa / ia : ia / fa)) * 100) };
}
export const grade = (ppi) => (ppi >= 200 ? "good" : ppi >= 150 ? "ok" : ppi >= 100 ? "low" : "poor");

// Look-alikes: sha is the exact file, dhash a 256-bit map of the shapes, colour a 4x4 colour grid. Measured on real
// photos: copies (resized, re-compressed, brightened, slightly cropped) differed by 4-49 shape bits with colours
// within 4-15; different photos by 70+ bits with colours 49+ apart.
const bitCount = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const hamming = (a, b) => a.reduce((n, v, i) => n + bitCount(v ^ b[i]), 0);
const colourDiff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length; // mean difference, 0-255
export function compare(a, b) {
  if (a.sha === b.sha) return "exact";
  const d = hamming(a.dhash, b.dhash), c = colourDiff(a.colour, b.colour);
  if (d <= 24 || (d <= 64 && c <= 12)) return "similar"; // same picture, another copy
  return d <= 100 && c <= 8 ? "shot" : null;             // a very similar shot
}
export const pairKey = (a, b) => [a, b].sort().join("|");

const relOf = (p) => `${p.removed ? "_removed/" : ""}${p.folder}/${p.file}`;
const byName = (a, b) => a.file.localeCompare(b.file, undefined, { numeric: true });
// Sort the photos of a year into months, Library and removed photos.
// scale: printed size of the frames compared with A4 (paper size and binding margin), for the sharpness ratings
export function sortPhotos(records, keptPairs = [], scale = 1) {
  const frames = FRAMES.map(f => ({ ...f, w: f.w * scale, h: f.h * scale }));
  const removed = records.filter(p => p.removed).sort((a, b) => b.removed - a.removed)
    .map(p => ({ id: p.id, rel: relOf(p), month: parseInt(p.folder, 10) - 1, folder: p.folder, file: p.file, size: p.size, removed: p.removed }));
  const all = [];
  const folder = (m) => ({ month: m, folder: folderName(m), pictures: records.filter(p => !p.removed && p.folder === folderName(m)).sort(byName).map(p => {
    const pic = { id: p.id, file: p.file, rel: relOf(p), size: p.size, w: p.w, h: p.h, issues: [],
      fit: frames.map(f => { const x = fit(p.w, p.h, f); return { ...x, grade: grade(x.ppi) }; }),
      // the whole photo inside the frame: nothing is cut
      fitWhole: frames.map(f => { const ppi = Math.round(Math.max(p.w / f.w, p.h / f.h)); return { ppi, cut: 0, grade: grade(ppi) }; }) };
    if (p.w < p.h) pic.issues.push({ level: "info", text: "Portrait photo: the frames are landscape, so the top and bottom are cut" });
    if (all.length < MAX_COMPARE) all.push({ pic, month: m, p });
    return pic;
  }) });
  const months = MONTHS.map((_, m) => folder(m)), library = folder(-1);
  const skip = new Set(keptPairs), dupPairs = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && dupPairs.length < MAX_PAIRS; j++) {
    const a = all[i], b = all[j], kind = compare(a.p, b.p);
    if (!kind || skip.has(pairKey(a.p.id, b.p.id))) continue;
    dupPairs.push({ a: a.pic.rel, b: b.pic.rel, kind });
    for (const [x, y] of [[a, b], [b, a]]) (x.pic.dups = x.pic.dups || []).push({ rel: y.pic.rel, month: y.month, file: y.pic.file, kind });
  }
  return { months, library, removed, dupPairs };
}

// First choice of frames: a number at the start of the name wins (1 = big). Otherwise the most landscape,
// sharpest photo gets the big frame and the next two the small ones.
function autoAssign(month) {
  const slots = [null, null, null];
  for (const p of month.pictures) { const n = /^\d+/.test(p.file) ? parseInt(p.file, 10) : 0; if (n >= 1 && n <= 3 && !slots[n - 1]) slots[n - 1] = p.file; }
  const rest = month.pictures.filter(p => !slots.includes(p.file)).sort((a, b) => (b.w / b.h >= 1.2) - (a.w / a.h >= 1.2) || b.fit[0].ppi - a.fit[0].ppi);
  for (let k = 0; k < 3; k++) if (!slots[k] && rest.length) slots[k] = rest.shift().file;
  return slots.map(f => (f ? { file: f, focus: "smart" } : null));
}
// A plan reduced to what a plan can hold: 12 months of 3 slots, each empty or { file, focus, rot }
export function cleanPlan(saved) {
  const list = (v) => (Array.isArray(v) ? v : []);
  return MONTHS.map((_, m) => FRAMES.map((_f, k) => {
    const x = list(list(saved)[m])[k];
    if (!x || typeof x.file !== "string" || !x.file) return null;
    return { file: x.file.slice(0, 255), focus: FOCUS.includes(x.focus) ? x.focus : "smart", ...(Number.isFinite(x.rot) ? { rot: Math.max(-15, Math.min(15, x.rot)) } : {}) };
  }));
}
// Merge the saved plan with the photos there are now
export function mergePlan(months, saved) {
  return months.map(mo => {
    const s = saved && saved[mo.month], names = new Set(mo.pictures.map(p => p.file));
    return s && s.some(x => x && names.has(x.file)) ? s.map(x => (x && names.has(x.file) ? x : null)) : autoAssign(mo);
  });
}
