// Everything the user makes is kept in this browser's own database (IndexedDB), on this device.
// notes:  settings, approved dates, picture choices and finished calendars, by key
// photos: one record per photo: { id, year, folder, file, removed, w, h, size, sha, dhash, colour }
// pixels: the photo as it was added, and two smaller copies for the screen: { id, original, view, thumb }
const NAME = "sagai-calendar-studio", STORES = ["notes", "photos", "pixels"];
let db = null;

const wait = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
function open() {
  db = db || new Promise((ok, no) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("notes");
      req.result.createObjectStore("photos", { keyPath: "id" }).createIndex("year", "year");
      req.result.createObjectStore("pixels", { keyPath: "id" });
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(new Error("This browser doesn't let the studio save your work. Private windows often block it: open the studio in a normal window."));
  });
  return db;
}
// Every tab notes the mark of the work it started with. "Delete everything" removes the mark, so a tab or a task that
// is still busy can't put anything back afterwards.
let mark = null;
const start = () => (mark = mark || (async () => {
  const t = (await open()).transaction("notes", "readwrite"), s = t.objectStore("notes"), now = (await wait(s.get("mark"))) || crypto.randomUUID();
  await wait(s.put(now, "mark"));
  return now;
})());
// Run `work` in one transaction: all of it is saved, or none of it
async function save(stores, work, any) {
  const mine = any ? null : await start(), t = (await open()).transaction([...new Set(["notes", ...stores])], "readwrite");
  const done = new Promise((ok, no) => {
    t.oncomplete = ok;
    t.onabort = () => no(t.error && t.error.name === "QuotaExceededError" ? new Error("This browser has no room left for more photos. Remove some photos, or free some space on this device.") : t.error || new Error("Your work could not be saved"));
  });
  done.catch(() => {}); // the error is thrown below
  let result;
  try {
    if (!any && (await wait(t.objectStore("notes").get("mark"))) !== mine) throw new Error("Everything was deleted from this browser. Open the studio again to start anew.");
    result = await work(...stores.map(s => t.objectStore(s)));
  } catch (e) { try { t.abort(); } catch { return done; } throw e; }
  await done;
  return result;
}
const read = async (store) => (await start(), await open()).transaction(store).objectStore(store);

// Safari can't store files in a private window, so files are kept as plain bytes with their type
const toBytes = async (o) => Object.fromEntries(await Promise.all(Object.entries(o).map(async ([k, v]) => [k, v instanceof Blob ? { type: v.type, bytes: await v.arrayBuffer() } : v])));
const toFiles = (o) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && v.bytes instanceof ArrayBuffer ? new Blob([v.bytes], { type: v.type }) : v]));

const get = async (key) => wait((await read("notes")).get(key));
const set = (key, value) => save(["notes"], (s) => { s.put(value, key); });
const getFile = async (key) => toFiles(await get(key));
const prefixed = (prefix) => IDBKeyRange.bound(prefix, prefix + "\uffff");
const keys = async (prefix) => wait((await read("notes")).getAllKeys(prefixed(prefix)));

const photosOf = async (year) => wait((await read("photos")).index("year").getAll(year));
const photoYears = async () => [...new Set((await wait((await read("photos")).getAll())).map(p => p.year))];
const pixelsOf = async (id) => toFiles(await wait((await read("pixels")).get(id)));
// Save a photo's record. name(all) gives its file name from the year's other photos, in the same transaction,
// so that two photos never get one name.
async function putPhoto(photo, name, pixels) {
  const kept = pixels && (await toBytes(pixels));
  return save(["photos", "pixels"], async (p, x) => {
    const all = await wait(p.index("year").getAll(photo.year)), next = { ...photo, file: name(all.filter(o => o.id !== photo.id)) };
    p.put(next);
    if (kept) x.put({ id: photo.id, ...kept });
    return next;
  });
}
// Save a finished calendar with the ids of the photos in it
async function putCalendar(key, value, ids) {
  const kept = await toBytes(value);
  return save(["notes", "photos"], async (n, p) => {
    for (const id of ids) if (!(await wait(p.get(id)))) throw new Error("A photo in this calendar was deleted while it was being built. Please build again.");
    n.put({ ...kept, photos: ids }, key);
  });
}
// Delete photos for good, with the finished calendars of that year that show them. Returns the number of calendars.
const deletePhotos = (year, ids) => save(["notes", "photos", "pixels"], async (n, p, x) => {
  let calendars = 0;
  for (const id of ids) { p.delete(id); x.delete(id); }
  for (const key of await wait(n.getAllKeys(prefixed(`calendar/${year}/`)))) if (((await wait(n.get(key))).photos || ids).some(id => ids.includes(id))) { n.delete(key); calendars++; }
  return calendars;
});
const tabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(NAME);
async function deleteEverything() {
  await save(STORES, (...all) => { for (const s of all) s.clear(); }, true);
  if (tabs) tabs.postMessage("deleted");
}
const whenDeleted = (work) => { if (tabs) tabs.onmessage = work; }; // another tab deleted everything

export { get, set, getFile, keys, photosOf, photoYears, pixelsOf, putPhoto, putCalendar, deletePhotos, deleteEverything, whenDeleted };
