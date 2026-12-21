// What the studio can do. The page calls these actions through api() in ui.js. All of it happens in this browser:
// nothing here sends anything anywhere, and the page's security policy (index.html) blocks requests to other addresses.
import * as DB from "./store.js";
import * as H from "./holidays.js";
import * as PLAN from "./plan.js";
import * as PAPER from "./paper.js";
import * as DP from "./docprops.js";
import { readPhoto, framePreview, forPrint } from "./photos.js";
import { buildDeck, checkDeck, ART, OVERVIEW_BANNER, SLIDES, FRAMES } from "./build.js";
import { readPages } from "./preview.js";

export const VERSION = "1.0.0";
const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const here = (path) => new URL("../" + path, import.meta.url);
async function load(path, as) {
  const res = await fetch(here(path)).catch(() => null);
  if (!res || !res.ok) throw new Error("Part of the studio could not be loaded. Check your internet connection and try again.");
  return res[as]();
}
const once = (work) => { let p = null; return () => (p = p || work().catch(e => { p = null; throw e; })); };
const config = once(async () => {
  const [australia, general, official] = await Promise.all(["australia", "general", "official-australia"].map(f => load(`config/${f}.json`, "json")));
  return { cals: { australia, general }, official: { australia: official } };
});
const dataAddress = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const art = once(async () => Object.fromEntries(await Promise.all(ART.map(async (name) => [name, await dataAddress(await load(`art/${name}.png`, "blob"))]))));

const text = (v, max) => String(v ?? "").replace(/[\x00-\x1f]/g, " ").trim().slice(0, max);
const needYear = (y) => { if (!Number.isInteger(y) || y < 2000 || y > 2099) throw new Error("Pick a year between 2000 and 2099."); };
async function calendarOf(id, region) {
  const { cals } = await config();
  if (!Object.hasOwn(cals, String(id))) throw new Error("Unknown calendar");
  const cal = cals[id];
  if (cal.regions && !Object.hasOwn(cal.regions, String(region))) throw new Error("Pick a state or territory first.");
  const reg = cal.regions ? region : null;
  return { cal, reg, key: reg ? `${cal.id}-${reg}` : cal.id, title: reg ? `${cal.title}, ${cal.regions[reg]}` : cal.title };
}
const DEFAULTS = { setupDone: false, calendarName: "", author: DP.DEFAULT_AUTHOR, region: "NSW" };
async function settings() {
  const s = { ...DEFAULTS, ...(await DB.get("settings")) };
  s.print = PAPER.normalise(s.print);
  return s;
}
const TYPES = ["holiday", "partial", "bank", "family"];
const realDate = (iso) => { const d = new Date(iso + "T00:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === iso; }; // refuses 31 February
export function cleanRow(r, year) {
  const row = { key: text(r.key, 60), id: text(r.id, 40), full: text(r.full, 80), short: text(r.short || r.full, 40), note: text(r.note, 80), date: text(r.date, 10),
    calculated: r.calculated ? text(r.calculated, 10) : null, type: TYPES.includes(r.type) ? r.type : "holiday", tentative: !!r.tentative, include: !!r.include, status: text(r.status, 20) };
  if (row.include && (!row.full || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !row.date.startsWith(String(year)) || !realDate(row.date))) throw new Error(`"${row.full || "New date"}" needs a name and a date in ${year}.`);
  return row;
}

// ---------- Photos
const KNOWN = new Map(); // "year/rel" to the photo's id, for the pictures on the page
async function listPhotos(year) {
  const all = await DB.photosOf(year);
  const list = PLAN.sortPhotos(all, (await DB.get(`kept/${year}`)) || [], PAPER.geometry((await settings()).print).f);
  for (const p of [...list.months, list.library].flatMap(m => m.pictures).concat(list.removed)) KNOWN.set(`${year}/${p.rel}`, p.id);
  return list;
}
async function photoAt(year, rel) {
  const id = KNOWN.get(`${year}/${rel}`), p = id && (await DB.photosOf(year)).find(x => x.id === id);
  if (!p) throw new Error("That photo can't be found");
  return p;
}
const freeName = (folder, removed, file) => (all) => PLAN.uniqueName(new Set(all.filter(p => p.folder === folder && !!p.removed === !!removed).map(p => p.file)), file);
async function place(photo, folder, removed) { // move a photo to a month, the Library or the removed photos
  return DB.putPhoto({ ...photo, folder, removed }, freeName(folder, removed, photo.file));
}
const drawn = new Map(); // finished screen pictures, by photo, frame and crop
export async function pictureAddress(year, rel, frame, focus) {
  const id = KNOWN.get(`${year}/${rel}`), key = `${id}|${frame}|${focus}`;
  if (!id) return null;
  if (!drawn.has(key)) drawn.set(key, DB.pixelsOf(id).then(px => (frame === undefined ? px.thumb : framePreview(px, Number(frame), focus || "smart"))).then(b => URL.createObjectURL(b)));
  drawn.get(key).catch(() => drawn.delete(key));
  return drawn.get(key);
}
const STYLE = (p) => ({ use: p.use !== false, style: PLAN.STYLES.includes(p.style) ? p.style : "scrapbook", overview: ["whole", "fill", "none"].includes(p.overview) ? p.overview : "whole" });

export const actions = {
  async status() {
    const s = await settings(), { cals } = await config();
    return { version: VERSION, setupDone: s.setupDone, region: s.region, slides: SLIDES, frames: FRAMES, suggestedYear: new Date().getFullYear() + 1,
      calendars: Object.values(cals).map(c => ({ id: c.id, title: c.title, region: c.region, regions: c.regions || null })) };
  },
  // Everything already made, so the user can pick up where they left off
  async projects() {
    const { cals } = await config(), dated = await DB.keys("dates/");
    const years = new Set([...dated.map(k => Number(k.split("/")[1])), ...(await DB.photoYears())]), projects = [];
    for (const year of [...years].sort((a, b) => b - a)) {
      const calendars = [];
      for (const cal of Object.values(cals)) for (const region of cal.regions ? Object.keys(cal.regions) : [null]) {
        const c = await calendarOf(cal.id, region), d = await DB.get(`dates/${year}/${c.key}`);
        if (!d) continue;
        const b = await DB.get(`calendar/${year}/${c.key}`);
        calendars.push({ id: cal.id, region, title: c.title, dates: d.rows.filter(r => r.include).length, built: b ? { modified: b.at } : null });
      }
      const p = await DB.get(`pictures/${year}`);
      projects.push({ year, calendars, photos: (await DB.photosOf(year)).filter(x => !x.removed).length, pictures: p ? { style: STYLE(p).style, filled: PLAN.cleanPlan(p.plan).flat().filter(Boolean).length } : null });
    }
    return { projects };
  },
  async gather({ year, calendar, region }) {
    needYear(year);
    const { cal, reg, key } = await calendarOf(calendar, region), { official } = await config();
    return { ...H.build(cal, year, reg, official[cal.id]), saved: (await DB.get(`dates/${year}/${key}`)) || null, links: cal.officialLinks };
  },
  async approve({ year, calendar, region, rows }) {
    needYear(year);
    const { key } = await calendarOf(calendar, region);
    await DB.set(`dates/${year}/${key}`, { approvedAt: new Date().toISOString(), rows: rows.map(r => cleanRow(r, year)) });
    return { saved: true };
  },
  async pictures({ year }) {
    needYear(year);
    const saved = await DB.get(`pictures/${year}`), list = await listPhotos(year);
    return { ...list, ...STYLE(saved || {}), plan: PLAN.mergePlan(list.months, saved && PLAN.cleanPlan(saved.plan)), saved: !!saved, styles: PLAN.STYLES, frames: PLAN.FRAMES, focus: PLAN.FOCUS };
  },
  async picturesSave({ year, plan, use, style, overview }) {
    needYear(year);
    await DB.set(`pictures/${year}`, { ...STYLE({ use, style, overview }), plan: PLAN.cleanPlan(plan) });
    return { saved: true };
  },
  // Add a photo to a month (-1 = Library)
  async pictureAdd({ year, month, file }) {
    needYear(year);
    const { info, pixels } = await readPhoto(file), folder = PLAN.folderName(month);
    const name = text(file.name, 200).replace(/[\\/]/g, "_").slice(-120) || "photo.jpg";
    return { file: (await DB.putPhoto({ id: crypto.randomUUID(), year, folder, removed: 0, ...info }, freeName(folder, 0, name), pixels)).file };
  },
  async picturesMove({ year, fromMonth, file, toMonth }) {
    const p = await photoAt(year, `${PLAN.folderName(fromMonth)}/${file}`);
    return { file: (await place(p, PLAN.folderName(toMonth), 0)).file };
  },
  async picturesRemove({ year, rel }) { const p = await photoAt(year, rel); await place(p, p.folder, Date.now()); return { removed: true }; },
  async picturesRestore({ year, rel }) { const p = await photoAt(year, rel), n = await place(p, p.folder, 0); return { restoredTo: `${n.folder}/${n.file}` }; },
  async picturesPurge({ year, rels }) {
    const ids = [];
    for (const rel of rels) { const p = await photoAt(year, rel); if (p.removed) ids.push(p.id); }
    return { deleted: ids.length, calendars: await DB.deletePhotos(year, ids) };
  },
  async picturesKeepBoth({ year, a, b }) {
    const list = (await DB.get(`kept/${year}`)) || [], key = PLAN.pairKey((await photoAt(year, a)).id, (await photoAt(year, b)).id);
    if (!list.includes(key)) await DB.set(`kept/${year}`, [...list, key]);
    return { kept: true };
  },
  async printGet() {
    const p = (await settings()).print;
    return { print: p, papers: Object.entries(PAPER.PAPERS).map(([id, x]) => ({ id, label: x.label, bindMm: x.bindMm })), geometry: PAPER.geometry(p) };
  },
  async printSet({ paper, binding, bindingMm }) { await actions.settingsSave({ print: { paper, binding, bindingMm } }); return actions.printGet(); },
  async settingsGet() {
    const { cals } = await config();
    return { version: VERSION, settings: await settings(), regions: cals.australia.regions, papers: Object.keys(PAPER.PAPERS) };
  },
  async settingsSave(v) {
    const s = await settings();
    if (v.author !== undefined) { s.author = text(v.author, 80); if (!s.author) throw new Error("Please give an author name."); }
    if (v.calendarName !== undefined) s.calendarName = text(v.calendarName, 60);
    if (v.region !== undefined) s.region = (await calendarOf("australia", v.region)).reg;
    if (v.print) s.print = PAPER.normalise(v.print);
    if (v.setupDone) s.setupDone = true;
    await DB.set("settings", s);
    return actions.settingsGet();
  },
  async build({ year, calendar, region }, progress = () => {}) {
    needYear(year);
    const { cal, reg, key, title } = await calendarOf(calendar, region), s = await settings(), geo = PAPER.geometry(s.print);
    const approved = await DB.get(`dates/${year}/${key}`);
    if (!approved) throw new Error(`The dates for ${year} are not approved yet.`);
    const dates = approved.rows.filter(r => r.include), saved = await DB.get(`pictures/${year}`), look = saved && STYLE(saved);
    let pictures = null, overviewBanners = null, plan = null;
    const used = new Set(); // ids of the photos in the calendar
    if (saved && look.use) {
      plan = PLAN.cleanPlan(saved.plan);
      const { months } = await listPhotos(year), total = plan.flat().filter(Boolean).length;
      let done = 0;
      pictures = plan.map(() => [null, null, null]);
      if (look.overview !== "none") overviewBanners = plan.map(() => null);
      for (let m = 0; m < 12; m++) {
        const first = plan[m].findIndex(Boolean);
        for (let k = 0; k < 3; k++) {
          const slot = plan[m][k];
          if (!slot) continue;
          const p = months[m].pictures.find(x => x.file === slot.file);
          if (!p) throw new Error(`${PLAN.MONTHS[m]}: ${slot.file} is no longer there. Go back to the Pictures stage.`);
          used.add(p.id); progress(++done, total);
          const out = await forPrint(await DB.pixelsOf(p.id), k, slot.focus, geo.f, overviewBanners && k === first ? { ...OVERVIEW_BANNER, mode: look.overview } : null);
          pictures[m][k] = out.photo;
          if (out.banner) overviewBanners[m] = out.banner;
        }
      }
    }
    const store = `calendar/${year}/${key}`, before = await DB.getFile(store);
    const bytes = await buildDeck({ year, dates, coverTitle: s.calendarName, regionName: reg ? cal.regions[reg] : "", art: await art(), pictures, overviewBanners, print: s.print,
      docProps: { author: s.author, previous: before ? await DP.readProps(before.blob) : null }, photoStyle: plan ? { style: look.style, rots: plan.map(row => row.map(x => (x && x.rot) || 0)) } : null });
    const check = await checkDeck(bytes, dates);
    check.props = await DP.check(bytes, s.author);
    if (check.props.some(p => !p.ok)) check.ok = false;
    const name = cal.fileName.replace("{year}", year).replace("{region}", reg || "");
    await DB.putCalendar(store, { name, at: Date.now(), blob: new Blob([bytes], { type: PPTX }) }, [...used]);
    return { name, title, size: bytes.length, check, print: { ...s.print, label: PAPER.PAPERS[s.print.paper].label } };
  },
  // The finished file, for the download button
  async calendar({ year, calendar, region }) {
    const b = await DB.getFile(`calendar/${year}/${(await calendarOf(calendar, region)).key}`);
    if (!b) throw new Error("Build the calendar first.");
    return b;
  },
  async preview(which) { return { title: (await calendarOf(which.calendar, which.region)).title, ...(await readPages((await actions.calendar(which)).blob)) }; },
  // Put the chosen author back into a calendar that was saved in PowerPoint
  async fixAuthor({ file }) {
    const { author } = await settings();
    let bytes;
    try { bytes = await DP.fix(file, author); } catch { throw new Error("That file is not a calendar in PowerPoint format, or it is too large."); }
    if ((await DP.check(bytes, author)).some(p => !p.ok)) throw new Error("The author could not be set in that file.");
    return { author, name: file.name, blob: new Blob([bytes], { type: PPTX }) };
  },
  whenDeleted: async (work) => DB.whenDeleted(work),
  async deleteEverything() { await DB.deleteEverything(); return { deleted: true }; },
};
