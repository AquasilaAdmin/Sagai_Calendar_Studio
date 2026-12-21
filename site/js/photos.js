// Opens, crops and resizes photos with the browser's own picture tools. The copies made here hold only the picture:
// the place, camera and time stored in a photo file never reach the calendar.
import { FRAMES } from "./plan.js";

const VIEW = 1000, THUMB = 260; // longest side in pixels of the two copies kept for the screen
function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const x = c.getContext("2d", { willReadFrequently: c.width * c.height < 40000 });
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  return [c, x];
}
// Draw part of a picture (box in source pixels) at w x h, halving step by step so that it stays smooth
function draw(src, box, w, h) {
  const steps = Math.min(4, Math.floor(Math.log2(Math.max(1, Math.min(box.w / w, box.h / h)))));
  let from = src, b = box;
  for (let i = steps; i >= 0; i--) {
    if (i > 0 && w * h * 4 ** i > 12e6) continue;
    const [c, x] = canvas(w * 2 ** i, h * 2 ** i);
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(from, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height); from = c; b = { x: 0, y: 0, w: c.width, h: c.height };
  }
  return from;
}
const whole = (src) => ({ x: 0, y: 0, w: src.width, h: src.height });
const inside = (src, max) => { const k = Math.min(1, max / Math.max(src.width, src.height)); return draw(src, whole(src), src.width * k, src.height * k); };
const toJpeg = (c, quality) => new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error("The photo could not be prepared"))), "image/jpeg", quality));

// The size of a photo from its header, before the whole picture is unpacked into memory. 0: not a picture.
async function pixelCount(file) {
  const img = new Image(), address = URL.createObjectURL(file);
  try { return await new Promise(ok => { img.onload = () => ok(img.naturalWidth * img.naturalHeight); img.onerror = () => ok(0); img.src = address; }); }
  finally { URL.revokeObjectURL(address); }
}
// Read a photo that the user adds. The browser turns it upright.
const MAX_BYTES = 150e6, MAX_PIXELS = 120e6;
async function readPhoto(file) {
  if (file.size > MAX_BYTES) throw new Error("larger than 150 MB");
  if ((await pixelCount(file)) > MAX_PIXELS) throw new Error("more than 120 megapixels: save a smaller copy first");
  let img;
  try { img = await createImageBitmap(file); }
  catch { throw new Error(/\.(heic|heif)$/i.test(file.name || "") ? "this browser can't open HEIC photos: save it as JPG first" : "not a picture this browser can open"); }
  try {
    const view = inside(img, VIEW), sha = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
    return { info: { w: img.width, h: img.height, size: file.size, sha: [...sha].map(b => b.toString(16).padStart(2, "0")).join(""), ...fingerprint(view) },
      pixels: { original: file, view: await toJpeg(view, 0.86), thumb: await toJpeg(inside(view, THUMB), 0.78) } };
  } finally { img.close(); }
}
const pixels = (c) => c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
const light = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
function fingerprint(src) { // see plan.js
  const g = pixels(draw(src, whole(src), 17, 16)), dhash = new Uint32Array(8);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (light(g, (y * 17 + x) * 4) > light(g, (y * 17 + x + 1) * 4)) dhash[y >> 1] |= 1 << ((y & 1) * 16 + x);
  return { dhash: [...dhash], colour: [...pixels(draw(src, whole(src), 4, 4))].filter((_, i) => i % 4 < 3) };
}

// Where to cut a photo so that it fills a frame of this shape. The result is in parts of the photo, from 0 to 1.
function cropBox(src, aspect, focus) {
  const a = src.width / src.height, w = a > aspect ? aspect / a : 1, h = a > aspect ? 1 : a / aspect;
  const at = { centre: [0.5, 0.5], top: [0.5, 0], bottom: [0.5, 1], left: [0, 0.5], right: [1, 0.5] }[focus] || interesting(src, w, h);
  return { x: (1 - w) * at[0], y: (1 - h) * at[1], w, h };
}
// Smart crop: find the part with the most detail, strong colour and skin tones
function interesting(src, w, h) {
  if (w > 0.995 && h > 0.995) return [0.5, 0.5];
  const c = inside(src, 120), d = pixels(c), W = c.width, H = c.height, across = w < h, sums = new Float64Array(across ? W : H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = (y * W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2], l = light(d, i) / 255, max = Math.max(r, g, b), min = Math.min(r, g, b);
    const edge = Math.abs(4 * light(d, i) - light(d, i - 4) - light(d, i + 4) - light(d, i - W * 4) - light(d, i + W * 4)) / 255;
    const len = Math.hypot(r, g, b) || 1, skin = 1 - Math.hypot(r / len - 0.735, g / len - 0.537, b / len - 0.415) / 0.13;
    const colour = max ? (max - min) / max : 0;
    sums[across ? x : y] += Math.min(1, edge) + (skin > 0 && l > 0.12 && l < 0.95 ? skin * 0.9 : 0) + (colour > 0.4 && l > 0.1 && l < 0.9 ? (colour - 0.4) * 0.4 : 0);
  }
  const n = sums.length, size = Math.max(1, Math.round((across ? w : h) * n)), room = n - size;
  let best = 0, where = 0.5;
  for (let s = 0; s <= room; s++) {
    let v = 0;
    for (let i = 0; i < size; i++) v += sums[s + i] * (1 - 0.35 * Math.abs((2 * i) / size - 1)); // the middle of the frame counts most
    const p = room ? s / room : 0.5;
    v *= 1 - 0.12 * Math.abs(p - (across ? 0.5 : 0.35)); // when in doubt stay near the middle, or a little above it
    if (v > best) { best = v; where = p; }
  }
  return across ? [where, 0.5] : [0.5, where];
}

// A soft copy of the photo that fills W x H, behind a photo that is shown whole
function softBackground(ctx, src, W, H, shade) {
  const b = cropBox(src, W / H, "centre");
  let c = draw(src, { x: b.x * src.width, y: b.y * src.height, w: b.w * src.width, h: b.h * src.height }, 24, Math.max(8, 24 * H / W));
  while (c.width * 2 < W) c = draw(c, whole(c), c.width * 2, c.height * 2);
  ctx.drawImage(c, 0, 0, W, H);
  ctx.fillStyle = `rgba(0,0,0,${shade})`; ctx.fillRect(0, 0, W, H);
}
// One photo at W x H pixels. src: the picture to draw. look: its small copy, which decides the smart crop, so that
// the calendar gets the same crop as the screen. strip: height at the bottom kept free of a whole photo.
function compose(src, look, W, H, focus, strip = 0) {
  if (!focus.startsWith("fit")) {
    const b = cropBox(look, W / H, focus);
    return draw(src, { x: b.x * src.width, y: b.y * src.height, w: b.w * src.width, h: b.h * src.height }, W, H);
  }
  const [c, x] = canvas(W, H), k = Math.min(W / src.width, (H - strip) / src.height), w = src.width * k, h = src.height * k;
  if (focus === "fit-white") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); } else softBackground(x, look, c.width, c.height, strip ? 0.15 : 0.08);
  x.drawImage(draw(src, whole(src), w, h), (W - w) / 2, (H - strip - h) / 2, w, h);
  return c;
}
async function withPictures(blobs, work) {
  const imgs = await Promise.all(blobs.map(b => createImageBitmap(b)));
  try { return await work(...imgs); } finally { imgs.forEach(i => i.close()); }
}
// How a frame will look, for the screen
const framePreview = (px, k, focus) => withPictures([px.view], (v) => toJpeg(compose(v, v, FRAMES[k].w * 90, FRAMES[k].h * 90, focus), 0.82));
// The photo for one frame of the finished calendar, and (for the first photo of a month) its banner on the year
// overview. banner: { w, h, strip, mode: "whole" | "fill" } in inches. Both are data addresses.
const forPrint = (px, k, focus, scale, banner) => withPictures([px.original, px.view], (img, view) => {
  const jpeg = (c, q) => c.toDataURL("image/jpeg", q), ppi = 220 * scale;
  return {
    photo: jpeg(compose(img, view, FRAMES[k].w * 300 * scale, FRAMES[k].h * 300 * scale, focus), 0.88),
    banner: banner ? jpeg(banner.mode === "whole" ? compose(img, view, banner.w * ppi, banner.h * ppi, "fit-blur", banner.strip * ppi)
      : compose(img, view, banner.w * ppi, banner.h * ppi, focus.startsWith("fit") ? "smart" : focus), 0.85) : null,
  };
});

export { readPhoto, framePreview, forPrint, cropBox };
