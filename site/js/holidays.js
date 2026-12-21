// Works out every holiday from its rule and compares the dates with the official list for that year, when the studio has one.

const pad = (n) => String(n).padStart(2, "0");
const toIso = (d) => d.toISOString().slice(0, 10);
const day = (iso) => new Date(iso + "T00:00:00Z");
const addDays = (iso, n) => { const d = day(iso); d.setUTCDate(d.getUTCDate() + n); return toIso(d); };
const weekday = (iso) => day(iso).getUTCDay();

// Easter Sunday in the Gregorian calendar (the "anonymous" algorithm)
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return `${y}-${pad(Math.floor((h + l - 7 * m + 114) / 31))}-${pad(((h + l - 7 * m + 114) % 31) + 1)}`;
}
// n-th weekday of a month (weekday 0 = Sunday; n = -1 for the last one)
function nthWeekday(year, month, wd, n) {
  if (n > 0) {
    const first = `${year}-${pad(month)}-01`;
    return addDays(first, ((wd - weekday(first) + 7) % 7) + 7 * (n - 1));
  }
  const last = toIso(new Date(Date.UTC(year, month, 0)));
  return addDays(last, -((weekday(last) - wd + 7) % 7));
}
function calculate(rule, year) {
  switch (rule.type) {
    case "fixed": return `${year}-${rule.md}`;
    case "easter": return addDays(easter(year), rule.offset || 0);
    case "nthWeekday": return nthWeekday(year, rule.month, rule.weekday, rule.n);
    case "onOrAfter": { const from = `${year}-${rule.md}`; return addDays(from, (rule.weekday - weekday(from) + 7) % 7); }
    case "dayBefore": return addDays(calculate(rule.of, year), -(rule.days || 1));
    default: throw new Error("Unknown rule type " + rule.type);
  }
}
// The entry for one state, or null when the holiday isn't kept there
function forRegion(h, region) {
  if (h.states && !h.states.includes(region)) return null;
  return { ...h, ...((h.byState || {})[region] || {}) };
}

// The official list for a year and state. lists: config/official-<calendar>.json, or null
function official(lists, year, region) {
  const all = lists && lists[year], list = all && all.regions[region];
  return list ? { ok: true, checked: all.checked, label: list.label, url: list.url, days: list.days } : { ok: false, days: {} };
}

function build(cal, year, region, lists = null) {
  const src = official(lists, year, region);
  const rows = [];
  for (const h0 of cal.holidays) {
    const h = forRegion(h0, region);
    if (!h) continue;
    const date = calculate(h.rule, year);
    rows.push({ key: h.id, id: h.id, full: h.full, short: h.short || h.full, calculated: date, date, note: h.note || "",
      type: h.type || "holiday", tentative: !!h.tentative, include: h.include !== false, extraDay: h.extraDay || null });
  }
  addExtraDays(cal, rows, year);
  for (const r of rows) { delete r.extraDay; r.status = !cal.regions ? "suggested" : src.days[r.date] ? "agree" : "calc-only"; }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const extras = Object.entries(src.days).filter(([d]) => !rows.some(r => r.date === d)).map(([date, name]) => ({ date, name }));
  return { year, calendar: cal.id, source: { ok: src.ok, label: src.label, url: src.url, checked: src.checked, count: Object.keys(src.days).length }, rows, extras };
}

// Weekend rules. extraDay = { on: "weekend" | "sunday", moves, years }
//  moves: the holiday itself moves to the weekday, and the original date is no longer a public holiday
//  years: the rule was declared for these years only
function addExtraDays(cal, rows, year) {
  const taken = new Set(rows.filter(r => r.type === "holiday").map(r => r.date));
  const extra = [];
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    const x = r.extraDay, wd = weekday(r.date);
    if (!x || (x.years && !x.years.includes(year))) continue;
    if (!(wd === 0 || (wd === 6 && x.on === "weekend"))) continue;
    let d = addDays(r.date, 1);
    while (taken.has(d) || [0, 6].includes(weekday(d))) d = addDays(d, 1);
    if (!d.startsWith(String(year))) continue;
    taken.add(d);
    extra.push({ ...r, key: r.key + "-extra", full: r.full + (x.moves ? " holiday" : " (additional day)"), short: r.short + (x.moves ? " holiday" : " (additional)"), calculated: d, date: d });
    if (x.moves) { r.type = "partial"; r.note = `public holiday on ${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`; }
  }
  rows.push(...extra);
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export { build, calculate, easter, nthWeekday };
