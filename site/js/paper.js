// Paper sizes and the top binding margin. Every deck is laid out for A4 landscape; A3, A5 and A6 have the same
// proportions, so the finished slides are scaled evenly. A binding margin is kept free at the top for spiral binding
// holes: the whole layout is shrunk evenly to fit below it and centred, so nothing is stretched.
const PAPERS = { // landscape, millimetres
  A3: { w: 420, h: 297, label: "A3 (420 × 297 mm)", format: "A3 Paper (297x420 mm)", bindMm: 15 },
  A4: { w: 297, h: 210, label: "A4 (297 × 210 mm)", format: "A4 Paper (210x297 mm)", bindMm: 15 },
  A5: { w: 210, h: 148, label: "A5 (210 × 148 mm)", format: "A5 Paper (148x210 mm)", bindMm: 12 },
  A6: { w: 148, h: 105, label: "A6 (148 × 105 mm)", format: "A6 Paper (105x148 mm)", bindMm: 10 },
};
const BASE = PAPERS.A4;
const EMU_PER_MM = 36000;

function normalise(print) {
  const p = Object.assign({ paper: "A4", binding: "top", bindingMm: null }, print || {});
  if (!Object.hasOwn(PAPERS, String(p.paper))) p.paper = "A4";
  if (p.binding !== "top") p.binding = "none";
  let mm = Number(p.bindingMm);
  if (!(mm >= 3 && mm <= 40)) mm = PAPERS[p.paper].bindMm;
  p.bindingMm = Math.round(mm * 10) / 10;
  return p;
}

// f: overall scale from the A4 layout; offsets in mm on the target page
function geometry(print) {
  const p = normalise(print), P = PAPERS[p.paper];
  const k = P.w / BASE.w;                                   // A4 -> chosen paper
  const bind = p.binding === "top" ? p.bindingMm : 0;
  const s = (P.h - bind) / P.h;                             // shrink to make room for the binding strip
  return { ...p, paperInfo: P, k, s, f: k * s, oxMm: (P.w - P.w * s) / 2, oyMm: bind, wMm: P.w, hMm: P.h };
}

// Scale one slide, layout or master XML (positions, sizes, font sizes, line widths, spacing, insets, shadows)
function scaleXml(xml, g) {
  const f = g.f, OX = Math.round(g.oxMm * EMU_PER_MM), OY = Math.round(g.oyMm * EMU_PER_MM);
  const n = (v) => Math.round(Number(v) * f);
  // positions: skip the empty frame of the slide's own shape tree (ext 0 x 0)
  xml = xml.replace(/<a:off x="(-?\d+)" y="(-?\d+)"\/>(\s*<a:ext cx="(\d+)" cy="(\d+)"\/>)/g, (m, x, y, rest, cx, cy) =>
    (cx === "0" && cy === "0") ? m : `<a:off x="${n(x) + OX}" y="${n(y) + OY}"/>` + rest.replace(/cx="(\d+)" cy="(\d+)"/, (_, a, b) => `cx="${n(a)}" cy="${n(b)}"`));
  xml = xml.replace(/(<a:(?:rPr|defRPr|endParaRPr)\b[^>]*?\ssz=")(\d+)"/g, (m, a, v) => `${a}${Math.max(100, n(v))}"`);
  xml = xml.replace(/(<a:ln\b[^>]*?\sw=")(\d+)"/g, (m, a, v) => `${a}${Math.max(3175, n(v))}"`);
  xml = xml.replace(/(<a:spcPts val=")(\d+)"/g, (m, a, v) => `${a}${n(v)}"`);
  xml = xml.replace(/\s(lIns|tIns|rIns|bIns)="(\d+)"/g, (m, k2, v) => ` ${k2}="${n(v)}"`);
  xml = xml.replace(/\s(blurRad|dist)="(\d+)"/g, (m, k2, v) => ` ${k2}="${n(v)}"`);
  return xml;
}

async function apply(zip, print) {
  const g = geometry(print);
  if (g.f === 1 && g.oxMm === 0 && g.oyMm === 0) return g;
  for (const name of Object.keys(zip.files).filter(x => /^ppt\/(slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(x))) {
    zip.file(name, scaleXml(await zip.file(name).async("string"), g));
  }
  const pf = zip.file("ppt/presentation.xml");
  if (pf) {
    const cx = Math.round(g.wMm * EMU_PER_MM), cy = Math.round(g.hMm * EMU_PER_MM);
    let x = await pf.async("string");
    x = x.replace(/<p:sldSz\b[^>]*\/>/, `<p:sldSz cx="${cx}" cy="${cy}"/>`);
    zip.file("ppt/presentation.xml", x);
  }
  return g;
}

export { PAPERS, normalise, geometry, apply, scaleXml };
