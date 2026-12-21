// Small helpers for every screen
import { actions, pictureAddress } from "./studio.js";

export const $ = (s, el = document) => el.querySelector(s);
export const SAGAI = { strategy: "#2457A6", architecture: "#0F7A74", governance: "#A87414", ai: "#B93A66" }; // the four Sagai colours
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const api = (name, body, progress) => actions[name](body || {}, progress);
// Sagai artwork: a robot or person tile, a pair, and the turning rings on waiting screens
export const tile = (kind, who) => `<img class="tile" src="brand/${kind}-${who}.svg" alt="">`;
export const cast = (...tiles) => `<div class="cast" aria-hidden="true">${tiles.join("")}</div>`;
export const rings = (small) => `<div class="rings ${small ? "small" : ""}" role="img" aria-label="Working"><img src="brand/mark.svg" alt=""></div>`;
export async function heroRings(box) { // drawn into the page so that the four rings can appear one by one
  try { box.innerHTML = await (await fetch("brand/hero.svg")).text(); } catch {}
}
export function toast(msg, err) {
  const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (err ? " err" : "");
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.className = "toast" + (err ? " err" : "")), err ? 6000 : 2800);
}
export function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Let the user choose files. It has to run straight from a click.
export function chooseFiles(accept, many, use) {
  const i = document.createElement("input");
  i.type = "file"; i.accept = accept; i.multiple = many; i.hidden = true;
  i.onchange = () => { const files = [...i.files]; i.remove(); if (files.length) use(files); };
  i.oncancel = () => i.remove();
  document.body.append(i); i.click();
}
// A photo on the page: <img ${photo(year, rel)}> is filled in as soon as it is on the page
export const photo = (year, rel, frame, focus) => `data-year="${year}" data-rel="${esc(rel)}"${frame === undefined ? "" : ` data-frame="${frame}" data-focus="${esc(focus)}"`}`;
const fill = (img) => { const { year, rel, frame, focus } = img.dataset; delete img.dataset.rel; pictureAddress(year, rel, frame, focus).then(a => { if (a) img.src = a; }).catch(() => {}); };
new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches("img[data-rel]")) fill(n); n.querySelectorAll("img[data-rel]").forEach(fill); } })
  .observe(document.documentElement, { childList: true, subtree: true });
