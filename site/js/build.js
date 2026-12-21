// Builds the PowerPoint file: cover, year overview, 12 months and a back page. The layout is A4 landscape,
// with three picture placeholders per month.
// JSZip and PptxGenJS come from vendor/ (see index.html).
import * as DP from "./docprops.js";
import * as PAPER from "./paper.js";
import { NAME_MEANING } from "./words.js";

const TEXT = {
  font: "Calibri", lang: "en-AU",
  title: "Calendar",
  months: ["January","February","March","April","May","June","July","August","September","October","November","December"],
  days: ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],
  short: ["S","M","T","W","T","F","S"],
  weekStart: 1, weekend: [6, 0],
  photo: "Insert picture here",
  tentNote: "* date to be confirmed",
};
const LEGEND = { h: "Public holiday", w: "Not a full public holiday", b: "Banks only", f: "Family date" };
const FLAG = { holiday: "h", partial: "w", bank: "b", family: "f" };

// Sagai artwork, used as supplied and never redrawn (see ARTWORK-TERMS.md)
const PEOPLE = [["strategy", "Strategy"], ["architecture", "Architecture"], ["governance", "Governance"], ["ai", "AI"]];
const ART = ["hero", "hero-on-dark", "mark", ...PEOPLE.flatMap(([id]) => ["robot-" + id, "person-" + id])];

/**
 * opts = { year, coverTitle, regionName ("" for a calendar without public holidays),
 *          dates: [{date:"YYYY-MM-DD", full, short, type: "holiday"|"partial"|"bank"|"family", note, tentative}],
 *          art: { name: data address of each picture in ART },
 *          pictures: 12 months of 3 data addresses or null, overviewBanners: 12 of the same,
 *          photoStyle, print, docProps }. Returns the .pptx as a Uint8Array.
 */
async function buildDeck(opts) {
  const YEAR = opts.year;
  const hol = opts.dates.map(h => {
    const [, m, d] = h.date.split("-").map(Number);
    return { m, d, full: h.full, short: h.short || h.full, kind: FLAG[h.type] || "h", note: h.note || "", star: h.tentative ? "*" : "" };
  }).sort((a, b) => a.m - b.m || a.d - b.d);
  const kinds = new Set(hol.map(h => h.kind));
  const L = { ...TEXT, sub: opts.regionName ? opts.regionName : "Our dates to remember",
    legend: ["h", "w", "b", "f"].filter(k => kinds.has(k)).map(k => [LEGEND[k], k]) };
const MC = ["2B4C7E","3E6FA8","2E8B57","3D9A40","689F38","E69500","EF6C00","D84315","C0392B","8E44AD","6D4C41","00838F"];
const INK = "1F2933", MUTED = "6B7684", LINE = "D9DEE5", RED = "C0392B", BLUE = "1F5FA8", BANKFILL = "E4EEFA", HOLFILL = "FDE7E3", WEFILL = "F7F2F1", TEAL = "0F7A74", FAMFILL = "E0F1EF";
  const COLOUR = { h: RED, w: MUTED, b: BLUE, f: TEAL }, FILL = { h: HOLFILL, w: "FFFFFF", b: BANKFILL, f: FAMFILL }, EDGE = { h: RED, w: LINE, b: BLUE, f: TEAL };

  const pres = new PptxGenJS();
  const W = 11.693, H = 8.268, M = 0.25; // A4 landscape, ~6 mm margin
  pres.defineLayout({ name: "A4L", width: W, height: H });
  pres.layout = "A4L";
  pres.title = `${(opts.coverTitle || "").trim() || L.title} ${YEAR}`;
  pres.theme = { headFontFace: L.font, bodyFontFace: L.font };
  const THEME = { name: `Calendar ${YEAR}`, headFontFace: L.font, bodyFontFace: L.font,
    colors: { dk1: INK, lt1: "FFFFFF", dk2: "1F3A5F", lt2: "F3F5F8", accent1: "2B4C7E", accent2: "2E8B57",
      accent3: "F9A825", accent4: "D84315", accent5: "8E44AD", accent6: "6D4C41", hlink: "2B4C7E", folHlink: "8E44AD" } };
  const T = (o) => Object.assign({ isTextBox: true, fontFace: L.font, lang: L.lang, margin: 0 }, o);
  const dim = (m) => new Date(YEAR, m + 1, 0).getDate();
  const order = [...Array(7)].map((_, i) => (i + L.weekStart) % 7);
  const isWE = (dow) => L.weekend.includes(dow);
  const Y = String(YEAR);
  const holOn = (m, d) => hol.filter(h => h.m === m + 1 && h.d === d);
  // The kind that colours a day: a public holiday wins, then a family date, then a bank day
  const dayKind = (m, d) => { const k = holOn(m, d).map(h => h.kind); return ["h", "f", "b"].find(x => k.includes(x)) || null; };
  const art = (slide, name, x, y, size, altText) => slide.addImage({ data: opts.art[name], x, y, w: size, h: size, altText });

  // Left column: photos. Right: grid.
  const LW = 5.3, GAP = 0.12, GX = M + LW + 0.3;
  const BIG_H = 3.35, SMALL_W = (LW - GAP) / 2, SMALL_H = 1.95, PY = 0.98;
  const PHS = [
    { name: "photo1", x: M, y: PY, w: LW, h: BIG_H },
    { name: "photo2", x: M, y: PY + BIG_H + GAP, w: SMALL_W, h: SMALL_H },
    { name: "photo3", x: M + SMALL_W + GAP, y: PY + BIG_H + GAP, w: SMALL_W, h: SMALL_H },
  ];
  const LIST_Y = PY + BIG_H + GAP + SMALL_H + 0.14; // ~6.54
  pres.defineSlideMaster({ title: "Month", background: { color: "FFFFFF" }, objects: [
    ...PHS.map(P => ({ placeholder: { options: { name: P.name, type: "image", x: P.x, y: P.y, w: P.w, h: P.h, fontSize: 12, color: "6B7684", align: "center", valign: "middle", fontFace: L.font }, text: L.photo } })),
  ] });

  // ---- Cover
  pres.addSection({ title: L.title });
  let s = pres.addSlide({ sectionTitle: L.title });
  s.background = { color: "0F2233" };
  art(s, "hero-on-dark", W - 6.05, 0.35, 5.7, "The Sagai rings: Strategy, Architecture, Governance and AI");
  const tg = 0.1, tw = (W - 1.4 - 11 * tg) / 12, th = 0.72, ty = 6.55; // the months, as a strip along the foot
  MC.forEach((c, i) => {
    const x = 0.7 + i * (tw + tg);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: ty, w: tw, h: th, fill: { color: c }, line: { color: c }, rectRadius: 0.08, objectName: `tile-${i + 1}` });
    s.addText(String(i + 1), T({ x, y: ty + 0.08, w: tw, h: 0.34, fontSize: 17, color: "FFFFFF", align: "center", bold: true }));
    s.addText(L.months[i].slice(0, 3), T({ x, y: ty + 0.42, w: tw, h: 0.22, fontSize: 10, color: "FFFFFF", align: "center", bold: true }));
  });
  const NAME = (opts.coverTitle || "").trim() || L.title;
  s.addText(NAME, T({ x: 0.7, y: 1.0, w: 5.0, h: 2.0, fontSize: NAME.length > 26 ? 34 : NAME.length > 14 ? 42 : 50, bold: true, color: "FFFFFF", valign: "bottom", fit: "shrink" }));
  s.addText(Y, T({ x: 0.7, y: 3.0, w: 5.0, h: 1.6, fontSize: 104, bold: true, color: "E3A62F" }));
  s.addText(L.sub, T({ x: 0.7, y: 4.75, w: 5.0, h: 0.5, fontSize: 18, color: "CADCFC" }));
  s.addText("Made with Sagai Calendar Studio", T({ x: 0.7, y: H - M - 0.42, w: W - 1.4, h: 0.3, fontSize: 11, color: "CADCFC", align: "center" }));

  // ---- Overview
  s = pres.addSlide({ sectionTitle: L.title });
  s.background = { color: "FFFFFF" };
  art(s, "mark", M, M + 0.02, 0.56, "The Sagai rings");
  s.addText(`${Y} at a glance`, T({ x: M + 0.7, y: M, w: W - 2 * M - 0.8 - 1.95 * L.legend.length, h: 0.6, fontSize: 30, bold: true, color: INK }));
  const ovLeg = L.legend, legW = 1.95;
  ovLeg.forEach(([label, kind], i) => {
    const lx = W - M - legW * (ovLeg.length - i);
    s.addShape(pres.shapes.RECTANGLE, { x: lx, y: M + 0.2, w: 0.2, h: 0.2, fill: { color: FILL[kind] }, line: { color: EDGE[kind], width: 0.75 } });
    s.addText(label, T({ x: lx + 0.28, y: M + 0.15, w: legW - 0.3, h: 0.3, fontSize: 11, italic: kind === "w", color: MUTED }));
  });
  const banners = !!opts.overviewBanners; // a photo banner (or the month colour) across the top of every month
  const gx = 0.2, gy = 0.2, ox = M, oy = banners ? 0.92 : 1.0;
  const bw = (W - 2 * M - 3 * gx) / 4, bh = (H - M - oy - 2 * gy) / 3;
  for (let m = 0; m < 12; m++) {
    const bx = ox + (m % 4) * (bw + gx), by = oy + Math.floor(m / 4) * (bh + gy);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: bx, y: by, w: bw, h: bh, fill: { color: "F3F5F8" }, line: { color: LINE, width: 0.75 }, rectRadius: 0.08 });
    let top;
    if (banners) {
      const B = OVERVIEW_BANNER, px = bx + B.inset, py = by + B.inset;
      const photo = opts.overviewBanners[m];
      if (photo) s.addImage({ data: photo, x: px, y: py, w: B.w, h: B.h, altText: `${L.months[m]}` });
      else s.addShape(pres.shapes.RECTANGLE, { x: px, y: py, w: B.w, h: B.h, fill: { color: MC[m] }, line: { color: MC[m] } });
      // month name on a soft dark strip along the bottom of the banner
      s.addShape(pres.shapes.RECTANGLE, { x: px, y: py + B.h - B.strip, w: B.w, h: B.strip, fill: { color: "000000", transparency: photo ? 50 : 82 }, line: { type: "none" } });
      s.addText(L.months[m], T({ x: px + 0.1, y: py + B.h - B.strip, w: B.w - 0.2, h: B.strip, fontSize: 13, bold: true, color: "FFFFFF", valign: "middle" }));
      top = py + B.h + 0.06;
    } else {
      s.addText(L.months[m], T({ x: bx + 0.12, y: by + 0.08, w: bw - 0.24, h: 0.32, fontSize: 14, bold: true, color: MC[m] }));
      top = by + 0.44;
    }
    const dowH = banners ? 0.18 : 0.22, gridY = top + dowH + (banners ? 0.02 : 0.02);
    const cw = (bw - 0.24) / 7, ch = (by + bh - 0.05 - gridY) / 6;
    order.forEach((d, i) => s.addText(L.short[d], T({ x: bx + 0.12 + i * cw, y: top, w: cw, h: dowH, fontSize: banners ? 8 : 9, bold: true,
      align: "center", color: isWE(d) ? RED : MUTED })));
    const first = (new Date(YEAR, m, 1).getDay() - L.weekStart + 7) % 7;
    for (let d = 1; d <= dim(m); d++) {
      const idx = first + d - 1, dow = new Date(YEAR, m, d).getDay();
      const x = bx + 0.12 + (idx % 7) * cw, y = gridY + Math.floor(idx / 7) * ch;
      const k = dayKind(m, d);
      if (k) s.addShape(pres.shapes.RECTANGLE, { x: x + 0.03, y: y + 0.01, w: cw - 0.06, h: ch - 0.02,
        fill: { color: FILL[k] }, line: { color: EDGE[k], width: 0.5 } });
      s.addText(String(d), T({ x, y, w: cw, h: ch, fontSize: banners ? 9 : 10, bold: !!k, align: "center", valign: "middle", color: k ? COLOUR[k] : isWE(dow) ? RED : INK }));
    }
  }

  // ---- Month slides
  for (let m = 0; m < 12; m++) {
    s = pres.addSlide({ masterName: "Month", sectionTitle: L.title });
    PHS.forEach((P, k) => {
      const img = opts.pictures && opts.pictures[m] && opts.pictures[m][k];
      if (img) {
        const st = (opts.photoStyle && opts.photoStyle.style) || "straight";
        const rot = st === "scrapbook" ? Number((opts.photoStyle.rots[m] || [])[k]) || 0 : 0;
        const b = photoBox(P, st, rot);
        // the style and tilt ride along in the alt text and are turned into PowerPoint settings after writing
        s.addImage({ data: img, placeholder: P.name, ...b, altText: `${L.months[m]} ${k + 1}|style=${st}|rot=${rot}` });
      } else {
        // empty frame: a dashed box shows where a picture goes (it prints, so fill every frame)
        s.addShape(pres.shapes.RECTANGLE, { x: P.x + 0.012, y: P.y + 0.012, w: P.w - 0.024, h: P.h - 0.024, fill: { color: "EEF1F5" }, line: { color: "AEB7C2", width: 1, dashType: "dash" }, objectName: "Empty picture frame" });
        s.addText("", { placeholder: P.name });
      }
    });
    const c = MC[m];
    s.addText([
      { text: L.months[m], options: { fontSize: 34, bold: true, color: c } },
      { text: "  " + Y, options: { fontSize: 20, color: MUTED } },
    ], T({ x: M, y: M - 0.05, w: LW - 0.7, h: 0.68, valign: "bottom", fit: "shrink" }));
    art(s, "mark", M + LW - 0.56, M + 0.04, 0.56, "The Sagai rings");

    const hs = hol.filter(h => h.m === m + 1);
    const hasTent = hs.some(h => h.star), family = hs.some(h => h.kind === "f");
    const head = !opts.regionName ? "Dates to remember" : family ? "Holidays and family dates" : "Public holidays";
    s.addText(head, T({ x: M, y: LIST_Y, w: LW, h: 0.32, fontSize: 14, bold: true, color: c }));
    const runs = (arr) => arr.flatMap((h, i) => [
      { text: h.d + "  ", options: { bold: true, color: COLOUR[h.kind] } },
      { text: h.full + h.star + (h.note ? ` (${h.note})` : ""), options: { color: h.kind === "w" ? MUTED : INK, italic: h.kind === "w", breakLine: i < arr.length - 1 } }]);
    if (hs.length) {
      const listY = LIST_Y + 0.36, listH = H - M - listY - (hasTent ? 0.22 : 0), fontSize = hs.length > 6 ? 10 : 12;
      const list = (arr, x, w) => s.addText(runs(arr), T({ x, y: listY, w, h: listH, fontSize, valign: "top", paraSpaceAfter: 2, fit: "shrink" }));
      if (hs.length > 3) { // two columns when the list is long, so it never runs into the bottom margin
        const half = Math.ceil(hs.length / 2);
        list(hs.slice(0, half), M, LW / 2 - 0.1); list(hs.slice(half), M + LW / 2 + 0.1, LW / 2 - 0.1);
      } else list(hs, M, LW);
      if (hasTent) s.addText(L.tentNote, T({ x: M, y: H - M - 0.2, w: LW, h: 0.2, fontSize: 9, italic: true, color: MUTED }));
    } else {
      s.addText(opts.regionName ? "No public holidays this month" : "No dates this month", T({ x: M, y: LIST_Y + 0.38, w: LW, h: 0.3, fontSize: 12, italic: true, color: MUTED }));
    }

    // grid
    const gx0 = GX, gy0 = M, gw = W - M - GX, cw = gw / 7;
    const first = (new Date(YEAR, m, 1).getDay() - L.weekStart + 7) % 7;
    const rows = Math.ceil((first + dim(m)) / 7);
    const hh = 0.38, gBottom = H - M - 0.32, rh = (gBottom - gy0 - hh) / rows;
    order.forEach((d, i) => s.addText(L.days[d], T({ x: gx0 + i * cw, y: gy0, w: cw, h: hh, fontSize: 11, bold: true,
      align: "center", valign: "middle", color: isWE(d) ? RED : INK, fit: "shrink" })));
    for (let i = 0; i < rows * 7; i++) {
      const x = gx0 + (i % 7) * cw, y = gy0 + hh + Math.floor(i / 7) * rh;
      const d = i - first + 1, inMonth = d >= 1 && d <= dim(m);
      const dow = order[i % 7];
      const hl = inMonth ? holOn(m, d) : [], k = inMonth ? dayKind(m, d) : null;
      s.addShape(pres.shapes.RECTANGLE, { x, y, w: cw, h: rh, line: { color: LINE, width: 0.75 },
        fill: { color: !inMonth ? "F7F8FA" : k ? FILL[k] : isWE(dow) ? WEFILL : "FFFFFF" } });
      if (!inMonth) continue;
      s.addText(String(d), T({ x: x + 0.06, y: y + 0.05, w: cw - 0.12, h: 0.32, fontSize: 16, bold: true,
        align: "right", color: k ? COLOUR[k] : isWE(dow) ? RED : INK }));
      if (hl.length)
        s.addText(hl.map((h, i) => ({ text: h.short + h.star, options: { color: COLOUR[h.kind], italic: h.kind === "w", breakLine: i < hl.length - 1 } })),
          T({ x: x + 0.05, y: y + 0.4, w: cw - 0.1, h: rh - 0.45, fontSize: 9, valign: "bottom", fit: "shrink" }));
    }
    const ly = H - M - 0.22;
    let lx = gx0;
    L.legend.forEach(([label, kind]) => {
      s.addShape(pres.shapes.RECTANGLE, { x: lx, y: ly + 0.02, w: 0.18, h: 0.18,
        fill: { color: FILL[kind] }, line: { color: EDGE[kind], width: 0.75 } });
      const step = gw / Math.max(3, L.legend.length);
      s.addText(label, T({ x: lx + 0.26, y: ly, w: step - 0.36, h: 0.22, fontSize: 9, italic: kind === "w", color: MUTED, fit: "shrink" }));
      lx += step;
    });
  }
  // ---- Back page: the Sagai story
  s = pres.addSlide({ sectionTitle: L.title });
  s.background = { color: "F4F6F8" };
  art(s, "hero", 0.35, 0.3, 5.1, "The Sagai rings: Strategy, Architecture, Governance and AI");
  s.addText("Why Sagai?", T({ x: 5.8, y: 0.95, w: 5.2, h: 0.6, fontSize: 30, bold: true, color: "0F2233" }));
  s.addText(NAME_MEANING, T({ x: 5.8, y: 1.65, w: 5.2, h: 2.6, fontSize: 15, color: INK, valign: "top", lineSpacingMultiple: 1.12 }));
  s.addText("sagai.com.au", T({ x: 5.8, y: 4.35, w: 5.2, h: 0.4, fontSize: 18, bold: true, color: "2457A6" }));
  const ts = 1.2, pairW = 2 * ts + 0.08, pg = (W - 1.2 - 4 * pairW) / 3;
  PEOPLE.forEach(([id, label], i) => {
    const x = 0.6 + i * (pairW + pg);
    art(s, "robot-" + id, x, 5.4, ts, `${label} robot`); art(s, "person-" + id, x + ts + 0.08, 5.4, ts, `${label} person`);
    s.addText(label, T({ x, y: 6.66, w: pairW, h: 0.3, fontSize: 13, bold: true, color: ["2457A6", "0F7A74", "8A6112", "B93A66"][i], align: "center" }));
  });
  s.addText((opts.regionName ? "Please check public holidays with your state or territory government: dates can change after printing.\n" : "") + "Made with Sagai Calendar Studio, a free tool from the Sagai Team",
    T({ x: 0.6, y: H - M - 0.55, w: W - 1.2, h: 0.4, fontSize: 11, color: MUTED, align: "center", valign: "middle" }));

  const buf = await pres.write({ outputType: "uint8array" });
  const zip = await JSZip.loadAsync(buf);
  for (const name of Object.keys(zip.files).filter(n => /ppt\/(slides|slideLayouts)\/[^/]+\.xml$/.test(n))) {
    const x = await zip.file(name).async("string");
    const y = stylePhotos(x.replace(/<p:ph(\s+)idx=/g, '<p:ph type="pic"$1idx='));
    if (y !== x) zip.file(name, y);
  }
  await applyTheme(zip, THEME);
  // paper size and top binding margin: scale the A4 layout evenly (A3/A5/A6 have the same proportions)
  const paper = await PAPER.apply(zip, opts.print);
  // document properties: author, title, created and modified times
  await DP.apply(zip, { author: (opts.docProps && opts.docProps.author) || DP.DEFAULT_AUTHOR, title: `${(opts.coverTitle || "").trim() || L.title} ${YEAR}`,
    subject: opts.regionName ? `${opts.regionName}, ${YEAR}` : String(YEAR), previous: opts.docProps && opts.docProps.previous,
    format: paper.paperInfo.format });
  return DP.pack(zip);
}

const SLIDES = 15, FRAMES = 36; // cover, overview, 12 months, back page; three frames per month

// The photo banner on each month of the year overview (inches): A4 landscape, 6 mm margin, 4 months per row
const OVERVIEW_BANNER = (() => { const W = 11.693, M = 0.25, gx = 0.2, bw = (W - 2 * M - 3 * gx) / 4, inset = 0.07; return { w: bw - 2 * inset, h: 0.9, inset, strip: 0.3 }; })();

// Where a photo sits inside its frame. Prints and scrapbook photos get a white border and shadow, and a
// tilted photo is shrunk so that, turned, it still stays inside its frame (never over the grid or a neighbour).
function photoBox(P, style, rot) {
  if (style === "straight") return { x: P.x, y: P.y, w: P.w, h: P.h };
  const inset = 0.09; // room for the border and shadow
  const a = Math.abs(rot) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
  const W = P.w - 2 * inset, H = P.h - 2 * inset;
  const k = Math.min(W / (P.w * c + P.h * sn), H / (P.w * sn + P.h * c));
  const w = P.w * k, h = P.h * k;
  return { x: P.x + (P.w - w) / 2, y: P.y + (P.h - h) / 2, w, h };
}

// Turn "|style=…|rot=…" in a photo's alt text into a real rotation, white border and soft shadow
function stylePhotos(xml) {
  return xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, (pic) => {
    const m = pic.match(/descr="([^"]*?)\|style=(\w+)\|rot=(-?[\d.]+)"/);
    if (!m) return pic;
    let out = pic.replace(m[0], `descr="${m[1]}"`);
    if (m[2] === "straight") return out;
    const rot = Math.round(Number(m[3]) * 60000);
    out = out.replace(/<a:xfrm(\s[^>]*)?>/, (t) => (rot ? `<a:xfrm rot="${rot}">` : t));
    return out.replace("</p:spPr>",
      '<a:ln w="57150"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln>' +
      '<a:effectLst><a:outerShdw blurRad="88900" dist="31750" dir="5400000" algn="t" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="33000"/></a:srgbClr></a:outerShdw></a:effectLst></p:spPr>');
  });
}

// Write the theme colours and fonts into ppt/theme/theme1.xml
async function applyTheme(zip, THEME) {
  for (const name of Object.keys(zip.files).filter(n => /^ppt\/theme\/theme\d+\.xml$/.test(n))) {
    let x = await zip.file(name).async("string");
    for (const [k, v] of Object.entries(THEME.colors)) {
      x = x.replace(new RegExp(`(<a:${k}>)[\\s\\S]*?(</a:${k}>)`), `$1<a:srgbClr val="${v}"/>$2`);
    }
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    x = x.replace(/(<a:theme[^>]*\sname=")[^"]*(")/, `$1${esc(THEME.name)}$2`);
    x = x.replace(/(<a:majorFont>\s*<a:latin typeface=")[^"]*(")/, `$1${esc(THEME.headFontFace)}$2`);
    x = x.replace(/(<a:minorFont>\s*<a:latin typeface=")[^"]*(")/, `$1${esc(THEME.bodyFontFace)}$2`);
    zip.file(name, x);
  }
}

// Reopen the file and confirm the slide count, the picture frames and that every date is on the slides
async function checkDeck(file, dates) {
  const zip = await DP.openDeck(file);
  const slides = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  let text = "";
  for (const s of slides) text += await zip.file(s).async("string");
  const unesc = text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&(?:apos|#39);/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const missing = dates.filter(h => !unesc.includes(h.full)).map(h => h.full);
  const pics = (text.match(/<p:ph type="pic"/g) || []).length;
  const photos = (text.match(/<p:pic>[\s\S]*?<\/p:pic>/g) || []).filter(x => x.includes('<p:ph type="pic"')).length; // frame photos only, not the overview banners
  return { slides: slides.length, pictureFrames: pics, photos, missing, ok: slides.length === SLIDES && pics === FRAMES && missing.length === 0 };
}

export { buildDeck, checkDeck, ART, OVERVIEW_BANNER, SLIDES, FRAMES };
