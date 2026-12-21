// Draws the pages of a finished calendar file on the screen and on paper. It reads the shapes, texts and pictures from
// the PowerPoint file itself, so what you see is what is in the file. It knows only what build.js writes.
import { openDeck } from "./docprops.js";

const PX = 9525; // PowerPoint units in one screen pixel (96 per inch), so a page has its true size on paper
const px = (v) => `${(Number(v) / PX).toFixed(3)}px`;
const kid = (el, name) => el && [...el.children].find(c => c.localName === name);
const deep = (el, ...names) => names.reduce(kid, el);
const FONTS = `Calibri, Carlito, "Segoe UI", "Helvetica Neue", Arial, "Nirmala UI", sans-serif`;

function colour(fill) {
  const c = kid(fill, "srgbClr");
  if (!c) return null;
  const a = kid(c, "alpha"), v = c.getAttribute("val");
  return a ? `rgba(${[0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)).join(",")},${Number(a.getAttribute("val")) / 100000})` : `#${v}`;
}
function box(x) { // a shape's place on the page
  const off = kid(x, "off"), ext = kid(x, "ext"), el = document.createElement("div");
  Object.assign(el.style, { position: "absolute", left: px(off.getAttribute("x")), top: px(off.getAttribute("y")), width: px(ext.getAttribute("cx")), height: px(ext.getAttribute("cy")) });
  if (x.getAttribute("rot")) el.style.transform = `rotate(${Number(x.getAttribute("rot")) / 60000}deg)`;
  return el;
}
function edge(el, pr) { // a line lies half inside and half outside the shape
  const ln = kid(pr, "ln"), c = ln && colour(kid(ln, "solidFill"));
  if (!c) return;
  const w = Number(ln.getAttribute("w") || PX) / PX, dash = kid(ln, "prstDash");
  el.style.outline = `${w.toFixed(3)}px ${dash && dash.getAttribute("val") !== "solid" ? "dashed" : "solid"} ${c}`; el.style.outlineOffset = `${(-w / 2).toFixed(3)}px`;
}
function writing(el, body) {
  const b = kid(body, "bodyPr"), t = document.createElement("div");
  Object.assign(el.style, { display: "flex", flexDirection: "column", justifyContent: { ctr: "center", b: "flex-end" }[b.getAttribute("anchor")] || "flex-start",
    padding: ["tIns", "rIns", "bIns", "lIns"].map(k => px(b.getAttribute(k) || 0)).join(" ") });
  if (kid(b, "normAutofit")) el.dataset.shrink = "1";
  for (const p of [...body.children].filter(c => c.localName === "p")) {
    const pr = kid(p, "pPr"), line = document.createElement("p"), space = deep(pr, "lnSpc", "spcPct"), after = deep(pr, "spcAft", "spcPts");
    Object.assign(line.style, { margin: 0, lineHeight: (1.2 * (space ? Number(space.getAttribute("val")) / 100000 : 1)).toFixed(3), textAlign: { ctr: "center", r: "right" }[pr && pr.getAttribute("algn")] || "left" });
    if (after) line.style.marginBottom = px(Number(after.getAttribute("val")) * 127);
    for (const r of p.children) {
      if (r.localName === "br") { line.append(document.createElement("br")); continue; }
      if (r.localName !== "r") continue;
      const rp = kid(r, "rPr"), s = document.createElement("span");
      s.textContent = kid(r, "t").textContent;
      Object.assign(s.style, { fontSize: `calc(${px(Number(rp.getAttribute("sz") || 1800) * 127)} * var(--shrink, 1))`, fontWeight: rp.getAttribute("b") === "1" ? 700 : 400, fontStyle: rp.getAttribute("i") === "1" ? "italic" : "normal", color: colour(kid(rp, "solidFill")) || "#000", whiteSpace: "pre-wrap" });
      line.append(s);
    }
    t.append(line);
  }
  t.style.width = "100%";
  el.append(t);
  return !!t.textContent;
}
function shape(sp) {
  const pr = kid(sp, "spPr"), x = kid(pr, "xfrm");
  if (!x) return null; // an empty picture frame: build.js draws a dashed box for it
  const el = box(x), fill = colour(kid(pr, "solidFill")), geo = kid(pr, "prstGeom");
  if (fill) el.style.background = fill;
  edge(el, pr);
  if (geo && geo.getAttribute("prst") === "roundRect") {
    const g = deep(geo, "avLst", "gd"), k = g ? Number(g.getAttribute("fmla").replace("val ", "")) / 100000 : 0.16667;
    el.style.borderRadius = `${(k * Math.min(parseFloat(el.style.width), parseFloat(el.style.height))).toFixed(2)}px`;
  }
  const has = kid(sp, "txBody") && writing(el, kid(sp, "txBody"));
  return fill || el.style.outline || has ? el : null;
}
function picture(pic, addresses) {
  const pr = kid(pic, "spPr"), el = box(kid(pr, "xfrm")), img = document.createElement("img");
  const id = [...deep(pic, "blipFill", "blip").attributes].find(a => a.localName === "embed").value;
  img.src = addresses[id]; img.alt = deep(pic, "nvPicPr", "cNvPr").getAttribute("descr") || "";
  Object.assign(img.style, { display: "block", width: "100%", height: "100%" });
  edge(el, pr);
  if (kid(pr, "effectLst")) el.style.boxShadow = "0 3px 9px rgba(0,0,0,.33)";
  el.append(img);
  return el;
}

let last = []; // picture addresses of the preview before this one
async function readPages(file) {
  const zip = await openDeck(file), xml = async (n) => new DOMParser().parseFromString(await zip.file(n).async("string"), "application/xml");
  last.forEach(a => URL.revokeObjectURL(a)); last = [];
  const media = {}, size = (await xml("ppt/presentation.xml")).getElementsByTagName("p:sldSz")[0], pages = [];
  const w = Number(size.getAttribute("cx")) / PX, h = Number(size.getAttribute("cy")) / PX;
  for (let n = 1; zip.file(`ppt/slides/slide${n}.xml`); n++) {
    const doc = await xml(`ppt/slides/slide${n}.xml`), addresses = {};
    for (const r of (await xml(`ppt/slides/_rels/slide${n}.xml.rels`)).getElementsByTagName("Relationship")) {
      const name = "ppt/" + r.getAttribute("Target").replace("../", "");
      if (!/\.(png|jpe?g)$/i.test(name)) continue;
      if (!media[name]) last.push(media[name] = URL.createObjectURL(new Blob([await zip.file(name).async("uint8array")], { type: /png$/i.test(name) ? "image/png" : "image/jpeg" })));
      addresses[r.getAttribute("Id")] = media[name];
    }
    const page = document.createElement("div"), slide = kid(doc.documentElement, "cSld");
    page.className = "page";
    Object.assign(page.style, { position: "relative", overflow: "hidden", width: `${w}px`, height: `${h}px`, fontFamily: FONTS, background: colour(deep(slide, "bg", "bgPr", "solidFill")) || "#fff" });
    for (const el of kid(slide, "spTree").children) {
      const drawn = el.localName === "sp" ? shape(el) : el.localName === "pic" ? picture(el, addresses) : null;
      if (drawn) page.append(drawn);
    }
    pages.push(page);
  }
  return { pages, w, h };
}
// Long texts are made smaller until they fit, as PowerPoint does. The page has to be on the screen for this.
function shrinkTexts(page) {
  for (const el of page.querySelectorAll("[data-shrink]")) for (let s = 0.95; s > 0.5 && el.firstChild.offsetHeight > el.clientHeight + 1; s -= 0.05) el.style.setProperty("--shrink", s.toFixed(2));
}

export { readPages, shrinkTexts };
