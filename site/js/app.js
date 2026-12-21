// Sagai Calendar Studio: the page. Six stages, and each one waits for the user before the next.
import { $, SAGAI, esc, api, tile, cast, rings, heroRings, toast, download, chooseFiles, photo } from "./ui.js";
import { startSetup } from "./setup.js";
import { shrinkTexts } from "./preview.js";
import { NAME_MEANING } from "./words.js";

const MC = ["#2B4C7E","#3E6FA8","#2E8B57","#3D9A40","#689F38","#E69500","#EF6C00","#D84315","#C0392B","#8E44AD","#6D4C41","#00838F"];
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const fmt = (iso) => { if (!iso) return "—"; const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)}`; };
const longDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const dow = (iso) => iso ? DOW[new Date(iso + "T00:00:00Z").getUTCDay()] : "";

const STEPS = [
  { t: "Choose the year", s: "Year and calendar", c: SAGAI.strategy },
  { t: "Gather dates", s: "Work out the holidays", c: SAGAI.architecture },
  { t: "Review and approve", s: "You decide", c: SAGAI.governance },
  { t: "Pictures", s: "Photos for each month", c: SAGAI.architecture },
  { t: "Build", s: "Make the calendar file", c: SAGAI.ai },
  { t: "Preview and print", s: "Check, print, done", c: SAGAI.strategy },
];
const [YEAR, GATHER, REVIEW, PICTURES, BUILD, PREVIEW] = [0, 1, 2, 3, 4, 5];

const S = {
  step: 0, reached: 0, status: null,
  year: new Date().getFullYear() + 1, cal: "australia", region: null,
  data: null, rows: null, approved: false, build: null, preview: null,
};
const clearDates = () => Object.assign(S, { data: null, rows: null, approved: false, build: null, preview: null });

function flip(year) {
  const el = $("#flip"); const old = el.textContent;
  el.innerHTML = String(year).split("").map((d, i) => `<b class="${old[i] !== d ? "turn" : ""}">${d}</b>`).join("");
}
function rail() {
  $("#rail").innerHTML = STEPS.map((st, i) => {
    const cls = i === S.step ? "active" : i <= S.reached ? "done" : "";
    return `<div class="step ${cls}" data-i="${i}" style="--c:${st.c}"><span class="dot">${i < S.reached && i !== S.step ? "✓" : i + 1}</span><div>${st.t}<small>${st.s}</small></div></div>`;
  }).join("");
  $("#rail").querySelectorAll(".step.done").forEach(el => el.onclick = () => go(+el.dataset.i));
}
function go(i) { S.pick = null; document.body.classList.remove("picking"); const pb = document.getElementById("pickbanner"); if (pb) pb.remove(); S.step = i; S.reached = Math.max(S.reached, i); rail(); render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
const CAST = [cast(tile("robot", "strategy"), tile("person", "strategy")), cast(tile("robot", "architecture")), cast(tile("person", "governance")), "", cast(tile("robot", "ai")), ""];
const shell = (i, title, lead, body, actions = "") =>
  `<div style="--c:${STEPS[i].c}"><div class="stagehead"><div><span class="kicker">Stage ${i + 1} of ${STEPS.length}</span><h2>${title}</h2><p class="lead">${lead}</p></div>${CAST[i]}</div>${body}<div class="actions">${actions}</div></div>`;
const calInfo = () => S.status.calendars.find(c => c.id === S.cal);
const calRegion = () => (calInfo().regions ? S.region : undefined);
const chosen = () => JSON.stringify([S.year, S.cal, calRegion()]); // to see whether an answer still belongs to what is on the screen
const calTitle = () => { const c = calInfo(); return c.regions ? `${c.title}, ${c.regions[S.region]}` : c.title; };

function render() {
  const el = $("#stage");
  el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
  [stageYear, stageGather, stageReview, stagePictures, stageBuild, stagePreview][S.step](el);
}

// ---------- Small confirm box (resolves true or false)
function confirmBox(title, html, okLabel, danger) {
  return new Promise((resolve) => {
    const d = document.createElement("div");
    d.className = "sheet dupdlg";
    d.innerHTML = `<div class="dupbox cbox" role="alertdialog" aria-modal="true" aria-labelledby="ctitle">
      <h2 id="ctitle">${title}</h2><div class="cbody">${html}</div>
      <div class="actions"><button class="btn ghost" data-c="0">Cancel</button><button class="btn ${danger ? "danger" : "gold"}" data-c="1">${okLabel}</button></div></div>`;
    const done = (v) => { d.remove(); document.removeEventListener("keydown", key); resolve(v); };
    const key = (e) => { if (e.key === "Escape") done(false); };
    d.onclick = (e) => { if (e.target === d) done(false); };
    d.querySelectorAll("[data-c]").forEach(b => b.onclick = () => done(b.dataset.c === "1"));
    document.addEventListener("keydown", key);
    document.body.appendChild(d);
    d.querySelector("[data-c='1']").focus();
  });
}

// ---------- Duplicate photos dialog
// pairs: [{a, b, kind}] (paths like "03 March/beach.jpg"). isFresh(rel): true for a photo just dropped in.
function dupDialog(pairs, isFresh, el, refresh, redraw, dirty) {
  let list = pairs.slice();
  const monthOf = (rel) => (/^Library/.test(rel) ? "Library" : MONTHS[parseInt(rel, 10) - 1] || "");
  const fileOf = (rel) => rel.split(/[\\/]/).pop();
  const info = (rel) => { for (const mo of S.pics.months) { const p = mo.pictures.find(x => x.rel === rel); if (p) return p; } return null; };
  const dlg = document.createElement("div");
  dlg.className = "sheet dupdlg";
  document.body.appendChild(dlg);
  const close = async (changed) => { dlg.remove(); document.body.style.overflow = ""; if (changed) { await refresh(); redraw(); dirty(); } else redraw(); };
  let changed = false;
  const side = (rel, other, i) => {
    const p = info(rel), fresh = isFresh && isFresh(rel);
    return `<div class="dside ${fresh ? "fresh" : ""}">
      <span class="dtag">${fresh ? "Just added" : "Already in the calendar"}</span>
      <img ${photo(S.year, rel)} alt="">
      <b>${esc(monthOf(rel))}</b><small>${esc(fileOf(rel))}${p ? ` · ${esc(p.w)}×${esc(p.h)}` : ""}</small>
      <button class="btn small ghost" data-rm="${i}" data-rel="${esc(rel)}">🗑 Remove this one</button></div>`;
  };
  const draw = () => {
    if (!list.length) return close(changed);
    dlg.innerHTML = `<div class="dupbox" role="dialog" aria-modal="true" aria-labelledby="duptitle">
      <div class="sheet-head"><h2 id="duptitle">⚠ ${isFresh ? "Already in your calendar?" : "Possible duplicate photos"}</h2><button class="x" id="dupx" aria-label="Close">✕</button></div>
      <p class="lead" style="margin:0 0 14px">${isFresh ? "Some photos you just added look like photos that are already there." : "These photos look like the same picture."} Keep both if that's intended, or remove one copy. It waits in the tray's <b>🗑 Removed</b> tab, so nothing is deleted.</p>
      <div class="dpairs">${list.map((pr, i) => {
        const [first, second] = isFresh && isFresh(pr.a) && !isFresh(pr.b) ? [pr.b, pr.a] : [pr.a, pr.b];
        return `<div class="dpair"><div class="dkind">${pr.kind === "exact" ? "Exact copy" : pr.kind === "similar" ? "Same picture (a resized, edited or re-saved copy)" : "Very similar shot (taken moments apart?)"}</div>
          <div class="dsides">${side(first, second, i)}<div class="dvs">=</div>${side(second, first, i)}</div>
          <div class="dact"><button class="btn small" data-keep="${i}">Keep both</button></div></div>`;
      }).join("")}</div>
      <div class="actions"><button class="btn ghost" id="dupkeepall">Keep all</button>
        ${isFresh ? `<button class="btn gold" id="duprmall">Remove all new copies</button>` : `<span></span>`}</div></div>`;
    dlg.querySelector("#dupx").onclick = () => close(changed);
    dlg.querySelectorAll("[data-keep]").forEach(b => b.onclick = async () => {
      const pr = list[+b.dataset.keep];
      try { await api("picturesKeepBoth", { year: S.year, a: pr.a, b: pr.b }); changed = true; list.splice(+b.dataset.keep, 1); draw(); } catch (e) { toast(e.message, true); }
    });
    dlg.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => {
      const rel = b.dataset.rel;
      try { await api("picturesRemove", { year: S.year, rel }); changed = true; list = list.filter(pr => pr.a !== rel && pr.b !== rel); toast(`Removed ${fileOf(rel)} (it's in the Removed tab)`); draw(); }
      catch (e) { toast(e.message, true); }
    });
    dlg.querySelector("#dupkeepall").onclick = async () => {
      try { for (const pr of list) await api("picturesKeepBoth", { year: S.year, a: pr.a, b: pr.b }); changed = true; list = []; draw(); } catch (e) { toast(e.message, true); }
    };
    const rmAll = dlg.querySelector("#duprmall");
    if (rmAll) rmAll.onclick = async () => {
      const rels = [...new Set(list.flatMap(pr => [pr.a, pr.b]).filter(r => isFresh(r)))];
      try { for (const r of rels) await api("picturesRemove", { year: S.year, rel: r }); changed = true; toast(`Removed ${rels.length} new cop${rels.length === 1 ? "y" : "ies"}`); list = []; draw(); }
      catch (e) { toast(e.message, true); }
    };
  };
  document.body.style.overflow = "hidden";
  draw();
}

// ---------- Pick up where the user left off
async function resume(p, c, stage) {
  toast(`Opening ${p.year}…`);
  clearDates();
  Object.assign(S, { year: p.year, pics: null });
  flip(S.year);
  if (c) {
    S.cal = c.id; if (c.region) S.region = c.region;
    try {
      S.data = await api("gather", { year: S.year, calendar: S.cal, region: calRegion() });
      S.rows = (S.data.saved || S.data).rows.map(r => ({ ...r })); S.approved = !!S.data.saved;
    } catch (e) { return toast(e.message, true); }
  }
  S.reached = c ? PREVIEW : YEAR;
  go(c ? stage : YEAR);
}
function projectsHtml() {
  const P = S.projects || [];
  if (!P.length) return "";
  const when = (ms) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  return `<div class="projects"><h3>Your calendars</h3><div class="pcards">${P.map((p, i) => `<div class="pcard">
      <div class="pyear">${esc(p.year)}</div>
      <div class="pinfo">
        ${p.calendars.map((c, j) => `<div class="pcal"><b>${esc(c.title)}</b><span class="chip ok">✓ ${c.dates} dates approved</span>
          ${c.built ? `<span class="chip info">built ${when(c.built.modified)}</span>` : `<span class="chip">not built yet</span>`}</div>
        <div class="pbtns">
          <button class="btn small" data-res="${i},${j},${PICTURES}">Pictures</button>
          <button class="btn small" data-res="${i},${j},${BUILD}">Build${c.built ? " again" : ""}</button>
          <button class="btn small" data-res="${i},${j},${PREVIEW}" ${c.built ? "" : "disabled"}>Preview and print</button>
          <button class="btn ghost small" data-res="${i},${j},${REVIEW}">Dates</button>
          <button class="btn ghost small" data-file="${i},${j}" ${c.built ? "" : "disabled"}>Download</button></div>`).join("") || `<div class="pcal"><span class="chip warn">No approved dates yet</span></div>`}
        <div class="pmeta">${p.photos} photo${p.photos === 1 ? "" : "s"} added${p.pictures ? `, ${p.pictures.filled} of ${S.status.frames} frames chosen, ${esc(p.pictures.style)} style` : ""}</div>
      </div></div>`).join("")}</div><h3 style="margin-top:28px">Or start a calendar</h3></div>`;
}
// ---------- Stage 1: the year and the calendar
function stageYear(el) {
  if (!S.projectsLoaded) { S.projectsLoaded = true; api("projects").then(r => { S.projects = r.projects; if (S.step === YEAR) render(); }).catch(() => {}); }
  const back = S.projects && S.projects.length;
  el.innerHTML = shell(YEAR, back ? "Welcome back" : "Which year are we making?",
    back ? "Carry on with a calendar you've started, or start a new one below. Everything you approved and chose is saved."
      : "Pick the year and the calendar. Each stage waits for your OK, and you can go back to a finished stage at any time.",
    `${projectsHtml()}<div class="yearpick">
       <button class="round" id="ym" aria-label="Previous year">−</button>
       <input id="year" type="number" min="2000" max="2099" value="${S.year}" aria-label="Year">
       <button class="round" id="yp" aria-label="Next year">+</button>
     </div>
     <div class="cards" role="radiogroup" aria-label="Calendar">${S.status.calendars.map(c => `
       <div class="calcard ${S.cal === c.id ? "on" : ""}" data-id="${c.id}" role="radio" aria-checked="${S.cal === c.id}" tabindex="0">
         <span class="tick">✓</span><h3>${esc(c.title)}</h3><p>${esc(c.region)}</p>
         ${c.regions ? `<select class="region" aria-label="State or territory">${Object.entries(c.regions).map(([k, v]) => `<option value="${k}" ${k === S.region ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>` : ""}
         <div class="tiles">${MC.map(m => `<i style="background:${m}"></i>`).join("")}</div>
       </div>`).join("")}</div>`,
    `<span></span><button class="btn gold" id="next">Gather dates for ${S.year} →</button>`);
  const restart = () => { clearDates(); S.reached = YEAR; rail(); };
  const setYear = (y) => {
    y = Math.max(2000, Math.min(2099, y | 0));
    if (y !== S.year) { S.year = y; restart(); }
    $("#year").value = y; flip(y); $("#next").textContent = `Gather dates for ${y} →`;
  };
  el.querySelectorAll("[data-res]").forEach(b => b.onclick = () => { const [i, j, stage] = b.dataset.res.split(",").map(Number); resume(S.projects[i], S.projects[i].calendars[j], stage); });
  el.querySelectorAll("[data-file]").forEach(b => b.onclick = () => { const [i, j] = b.dataset.file.split(",").map(Number), c = S.projects[i].calendars[j]; saveFile({ year: S.projects[i].year, calendar: c.id, region: c.region }); });
  $("#ym").onclick = () => setYear(S.year - 1);
  $("#yp").onclick = () => setYear(S.year + 1);
  $("#year").oninput = (e) => { if (String(e.target.value).length === 4) setYear(+e.target.value); };
  el.querySelectorAll(".calcard").forEach(card => {
    const pick = () => { if (S.cal === card.dataset.id) return; S.cal = card.dataset.id; restart(); el.querySelectorAll(".calcard").forEach(c => { const on = c === card; c.classList.toggle("on", on); c.setAttribute("aria-checked", on); }); };
    card.onclick = pick;
    card.onkeydown = (e) => { if (!e.target.closest("select") && (e.key === " " || e.key === "Enter")) { e.preventDefault(); pick(); } };
  });
  el.querySelectorAll("select.region").forEach(sel => sel.onchange = () => { S.region = sel.value; api("settingsSave", { region: S.region }).catch(() => {}); restart(); });
  $("#next").onclick = () => { setYear(+$("#year").value); go(GATHER); };
}

// ---------- Stage 2: work out the dates and compare them with the official list
async function stageGather(el) {
  const au = !!calInfo().regions;
  el.innerHTML = shell(GATHER, `Gathering the ${S.year} dates`,
    au ? "Every public holiday is worked out from its rule, then compared with your state or territory's official list when the studio has it."
      : "The general calendar has no public holidays. It starts with a few common dates, switched off, and you add your own in the next stage.",
    `<div class="gather"><div class="gcard" id="gbox"><h3>${esc(calTitle())}</h3>${rings()}</div></div>`,
    `<button class="btn ghost" id="back">← Back</button><button class="btn gold" id="next" disabled>Review the dates →</button>`);
  $("#back").onclick = () => go(YEAR);
  const at = chosen();
  try {
    const [d] = await Promise.all([S.data || api("gather", { year: S.year, calendar: S.cal, region: calRegion() }), new Promise(r => setTimeout(r, S.data ? 0 : 900))]);
    if (S.step !== GATHER || at !== chosen()) return; // the user went on, or chose another calendar
    S.data = d; if (!S.rows) S.rows = d.rows.map(r => ({ ...r }));
    const agree = d.rows.filter(r => r.status === "agree").length, src = d.source;
    $("#gbox").innerHTML = `<h3>${esc(calTitle())}</h3>
      <div class="line"><span class="ic">🗓</span><div><b>${d.rows.length} dates worked out</b><span>${au ? "From fixed dates, Easter, weekday rules and weekend rules" : "Common dates, all switched off"}</span></div></div>
      ${au ? (src.ok ? `<div class="line"><span class="ic">✓</span><div><b>${agree} of ${d.rows.length} are on the official ${S.year} list</b><span>${esc(src.label)}, as read on ${longDate(src.checked)}. Lists can change, so please check again before you print.</span></div></div>`
        : `<div class="line"><span class="ic">!</span><div><b>No official list for ${S.year} in this version</b><span>The dates are calculated only. Compare each one with the official list before you approve.</span></div></div>`) : ""}
      ${d.saved ? `<div class="line"><span class="ic">💾</span><div><b>You approved dates for ${S.year} on ${new Date(d.saved.approvedAt).toLocaleDateString()}</b><span><button class="btn small" id="load">Use my approved dates</button></span></div></div>` : ""}`;
    $("#load") && ($("#load").onclick = () => { S.rows = d.saved.rows.map(r => ({ ...r })); S.approved = true; toast("Loaded your approved dates"); go(REVIEW); });
    $("#next").disabled = false;
    $("#next").onclick = () => go(REVIEW);
  } catch (e) { if (S.step === GATHER && at === chosen()) $("#gbox").innerHTML = `<h3>${esc(calTitle())}</h3><p class="note">${esc(e.message)}</p>`; }
}

// ---------- Stage 3: the user checks and approves
const TYPE_LABEL = { holiday: "Public holiday", partial: "Not a full public holiday", bank: "Banks only", family: "Family date" };
function stageReview(el) {
  const d = S.data, rows = S.rows, au = !!calInfo().regions, src = d.source;
  const pill = (r) => ({ agree: `<span class="chip ok">✓ On the official list</span>`, "calc-only": `<span class="chip warn">Calculated only</span>`, suggested: `<span class="chip">Suggested</span>`,
    edited: `<span class="chip info">Edited by you</span>`, added: `<span class="chip info">Added by you</span>` }[r.status] || "");
  const links = (src.ok ? [{ label: src.label, url: src.url }] : []).concat(d.links || []);
  el.innerHTML = shell(REVIEW, "Review and approve the dates",
    au ? "Check each date against the official list. Change a date, switch one off, or add birthdays and other family dates. Nothing is printed until you approve it."
      : "Switch on the dates you want, and add your own holidays, birthdays and family dates.",
    `${links.length ? `<div class="links">${links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join("")}</div>` : ""}
     ${au && !src.ok ? `<p class="note">This version has no official list for ${S.year}. Governments sometimes add or move a holiday, so compare every date before you approve.</p>` : ""}
     ${(d.extras || []).length ? `<p class="note">The official list also has: ${d.extras.map(e => `<b>${fmt(e.date)}</b> ${esc(e.name)}`).join(", ")}.</p>` : ""}
     <div class="scroll"><table class="table">
       <thead><tr><th>Use</th><th>Date</th><th>Name</th><th>Type</th><th>Check</th><th title="Marked with * on the calendar">To be confirmed</th><th></th></tr></thead>
       <tbody>${rows.map((r, i) => `
         <tr class="${r.include ? "" : "off"}" data-i="${i}">
           <td><label class="switch"><input type="checkbox" data-f="include" ${r.include ? "checked" : ""} aria-label="Use ${esc(r.full)}"><i></i></label></td>
           <td><input type="date" data-f="date" value="${esc(r.date)}" min="${S.year}-01-01" max="${S.year}-12-31" aria-label="Date"><span class="dow">${dow(r.date)}</span></td>
           <td class="name">${r.status === "added" ? `<input type="text" data-f="full" maxlength="80" value="${esc(r.full)}" placeholder="Name, for example Grandma's birthday"><input type="text" data-f="short" maxlength="40" value="${esc(r.short)}" placeholder="Short name for the day box (optional)" style="margin-top:4px">` : `<b>${esc(r.full)}</b><span>${esc(r.note)}</span>`}</td>
           <td><select data-f="type" aria-label="Type">${Object.entries(TYPE_LABEL).filter(([k]) => k !== "bank" || r.type === "bank").map(([k, v]) => `<option value="${k}" ${r.type === k ? "selected" : ""}>${v}</option>`).join("")}</select></td>
           <td>${pill(r)}</td>
           <td><label class="switch"><input type="checkbox" data-f="tentative" ${r.tentative ? "checked" : ""} aria-label="To be confirmed"><i></i></label></td>
           <td>${r.status === "added" ? `<button class="btn ghost small" data-drop="${i}" aria-label="Delete this date">✕</button>` : ""}</td>
         </tr>`).join("")}</tbody></table></div>
     <div style="margin-top:12px"><button class="btn small" id="add">＋ Add a date</button></div>
     <div class="approve"><label><input type="checkbox" id="ok" ${S.approved ? "checked" : ""}> I've checked these dates for ${S.year}</label>
       <button class="btn" id="approve">${S.approved ? "Approved ✓ Save again" : "Approve these dates"}</button></div>`,
    `<button class="btn ghost" id="back">← Back</button><button class="btn gold" id="next" ${S.approved ? "" : "disabled"}>Pictures →</button>`);
  const changed = () => { S.approved = false; S.build = null; $("#ok").checked = false; $("#next").disabled = true; $("#approve").textContent = "Approve these dates"; };
  el.querySelectorAll("tbody tr").forEach(tr => {
    const r = rows[+tr.dataset.i];
    tr.querySelectorAll("[data-f]").forEach(inp => inp.onchange = () => {
      const f = inp.dataset.f;
      r[f] = inp.type === "checkbox" ? inp.checked : inp.value;
      if (f === "date") { if (r.status !== "added") r.status = "edited"; tr.querySelector(".dow").textContent = dow(r.date); tr.cells[4].innerHTML = pill(r); }
      if (f === "include") tr.classList.toggle("off", !r.include);
      changed();
    });
  });
  el.querySelectorAll("[data-drop]").forEach(b => b.onclick = () => { rows.splice(+b.dataset.drop, 1); changed(); render(); });
  $("#add").onclick = () => {
    rows.push({ key: "added-" + Date.now(), id: "added", full: "", short: "", note: "", calculated: null, date: `${S.year}-01-01`, status: "added", type: "family", tentative: false, include: true });
    changed(); render(); const box = $(".scroll"); box.scrollTop = box.scrollHeight; box.querySelector("tr:last-child [data-f=full]").focus();
  };
  $("#approve").onclick = async () => {
    if (!$("#ok").checked) return toast("Tick “I've checked these dates” first", true);
    const bad = rows.find(r => r.include && (!r.date || !r.date.startsWith(String(S.year)) || !r.full.trim()));
    if (bad) return toast(`"${bad.full || "New date"}" needs a name and a date in ${S.year}`, true);
    rows.forEach(r => { if (!r.short) r.short = r.full; });
    rows.sort((a, b) => a.date.localeCompare(b.date));
    try { await api("approve", { year: S.year, calendar: S.cal, region: calRegion(), rows }); S.approved = true; toast("Approved and saved"); render(); }
    catch (e) { toast(e.message, true); }
  };
  $("#back").onclick = () => go(GATHER);
  $("#next").onclick = () => go(PICTURES);
}

// ---------- Stage 4: pictures
let pickEscBound = false;
// Month name, or "Library" for photos not given a month yet (month -1)
const monthLabel = (m) => (m === -1 ? "Library" : MONTHS[m]);
const folderData = (m) => (m === -1 ? S.pics.library : S.pics.months[m]);

// Tilts for the scrapbook style: the big photo leans one way, the two small ones lean in opposite directions
const rnd = (a, b) => a + Math.random() * (b - a);
function monthTilts() {
  const sign = Math.random() < 0.5 ? -1 : 1;
  return [sign * rnd(0.9, 2.2), -sign * rnd(1.6, 3.5), sign * rnd(1.6, 3.5)].map(x => Math.round(x * 10) / 10);
}
function ensureTilts(plan, force) {
  plan.forEach(row => { const t = monthTilts(); row.forEach((x, k) => { if (x && (force || typeof x.rot !== "number")) x.rot = t[k]; }); });
}
const FOCUS_LABEL = { smart: "Crop: smart", centre: "Crop: centre", top: "Crop: top", bottom: "Crop: bottom", left: "Crop: left", right: "Crop: right",
  "fit-blur": "Whole photo: blurred edges", "fit-white": "Whole photo: white edges" };
const STYLE_INFO = {
  straight: ["Straight", "Photos fill their frames, square to the page"],
  prints: ["Prints", "White border and soft shadow, like real photo prints"],
  scrapbook: ["Scrapbook", "Prints tilted slightly, each a different way"],
};
const GRADE = { good: ["ok", "Sharp"], ok: ["info", "Fine"], low: ["warn", "May look soft"], poor: ["bad", "Too small, will look blurry"] };
async function stagePictures(el) {
  el.innerHTML = shell(PICTURES, "Pictures for each month", "Opening your photos…",
    rings(), "");
  const year = S.year;
  let pics;
  try { pics = await api("pictures", { year }); } catch (e) { return toast(e.message, true); }
  if (S.step !== PICTURES || S.year !== year) return;
  S.pics = pics;
  ensureTilts(S.pics.plan);
  drawPictures(el);
}
function drawPictures(el) {
  const P = S.pics;
  const pic = (m, file) => P.months[m].pictures.find(p => p.file === file);
  const total = P.months.reduce((n, mo) => n + mo.pictures.length, 0) + P.library.pictures.length;
  // Spare photos: the Library, plus photos in a month folder that no frame uses
  const spare = P.library.pictures.map(p => ({ ...p, m: -1 })).concat(...P.months.map(mo => {
    const used = new Set(P.plan[mo.month].filter(Boolean).map(x => x.file));
    return mo.pictures.filter(p => !used.has(p.file)).map(p => ({ ...p, m: mo.month }));
  }));
  const removed = P.removed || [];
  if (S.trayClosed === undefined) S.trayClosed = !spare.length && !removed.length; // an empty tray starts folded away
  const tab = S.trayTab === "removed" ? "removed" : "spare";
  const when = (ms) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const trayHtml = `<div class="tray ${S.trayClosed ? "closed" : ""}" data-drop-m="-1">
      <div class="trayhead"><b>Photo tray</b>
        <button class="ttab ${tab === "spare" ? "on" : ""}" data-tab="spare">Spare (${spare.length})</button>
        <button class="ttab ${tab === "removed" ? "on" : ""}" data-tab="removed">🗑 Removed (${removed.length})</button>
        <span>${tab === "spare" ? "Drag a photo onto any frame, or click it and then click a frame.  Drag a frame here to take its photo out."
          : "Out of the calendar, but not deleted yet. Drag one onto a frame to use it again, ↩ to make it a spare, ✕ to delete it for good."}</span>
        <button class="btn small addbtn" data-add="-1">＋ Add photos</button>
        ${tab === "removed" && removed.length ? `<button class="btn ghost small" id="emptybin">Empty bin</button>` : ""}
        <button class="btn ghost small" id="traytoggle">${S.trayClosed ? "▲ Show" : "▼ Hide"}</button></div>
      <div class="trayrow">${tab === "spare" ? (spare.length ? spare.map(p => `
        <figure class="tphoto ${p.dups ? "dup" : ""} ${S.pick && S.pick.file === p.file && S.pick.m === p.m ? "picked" : ""}" data-drag-m="${p.m}" data-drag-file="${esc(p.file)}" title="${esc(p.file)}">
          <img draggable="false" ${photo(S.year, p.rel)} alt="">
          <span class="tmonth" style="--c:${p.m === -1 ? "#6B7684" : MC[p.m]}">${p.m === -1 ? "Library" : MONTHS[p.m].slice(0, 3)}</span>
          ${p.dups ? `<span class="dupbadge">⚠</span>` : ""}
          <button class="figdel" data-del="${esc(p.rel)}" title="Remove this photo (it goes to the Removed tab)" aria-label="Remove ${esc(p.file)}">🗑</button>
        </figure>`).join("") : `<p class="trayempty">No spare photos. Add photos here to keep them until you choose a month.</p>`)
      : (removed.length ? removed.map((r, i) => `
        <figure class="tphoto removed ${S.pick && S.pick.removed === r.rel ? "picked" : ""}" data-drag-removed="${esc(r.rel)}" title="${esc(r.file)} · removed ${when(r.removed)}">
          <img draggable="false" ${photo(S.year, r.rel)} alt="">
          <span class="tmonth" style="--c:#6B7684">${r.folder === "Library" ? "Library" : esc((MONTHS[r.month] || r.folder).slice(0, 3))}</span>
          <button class="tbtn restore" data-restore="${i}" title="Restore as a spare photo" aria-label="Restore ${esc(r.file)}">↩</button>
          <button class="tbtn purge" data-purge="${i}" title="Delete for good" aria-label="Delete ${esc(r.file)} for good">✕</button>
        </figure>`).join("") : `<p class="trayempty">Nothing removed. Photos you remove with 🗑 wait here, so you can change your mind.</p>`)}</div></div>`;
  const filled = P.plan.reduce((n, sl) => n + sl.filter(Boolean).length, 0);
  const soft = P.plan.reduce((n, sl, m) => n + sl.filter((x, k) => x && pic(m, x.file) && ["low", "poor"].includes(pic(m, x.file).fit[k].grade)).length, 0);
  const slot = (m, k) => {
    const x = P.plan[m][k], fr = P.frames[k], p = x && pic(m, x.file);
    const opts = `<option value="">— empty —</option>` + P.months[m].pictures.map(q => `<option value="${esc(q.file)}" ${x && x.file === q.file ? "selected" : ""}>${esc(q.file)}</option>`).join("");
    const whole = x && x.focus && x.focus.startsWith("fit");
    const f = p && (whole ? p.fitWhole[k] : p.fit[k]), g = f && GRADE[f.grade];
    return `<div class="slot ${k ? "small" : "big"}">
      <div class="frame" data-drop-m="${m}" data-drop-k="${k}" style="--rot:${P.style === "scrapbook" && x && x.rot ? x.rot : 0}deg">${p ? `<img draggable="false" data-drag-m="${m}" data-drag-file="${esc(p.file)}" ${photo(S.year, p.rel, k, x.focus)} alt="${esc(fr.label)}">` : `<span>${esc(fr.label)}<br>empty<br><small>click to add a photo</small></span>`}</div>
      <select data-m="${m}" data-k="${k}" data-f="file" aria-label="${esc(fr.label)}">${opts}</select>
      ${p ? `<select data-m="${m}" data-k="${k}" data-f="focus" aria-label="Crop position">${P.focus.map(fo => `<option value="${fo}" ${x.focus === fo ? "selected" : ""}>${FOCUS_LABEL[fo] || fo}</option>`).join("")}</select>
        <div class="q">${(() => {
          const elsewhere = (p.dups || []).filter(d => (S.pics.plan[d.month] || []).some(x => x && x.file === d.file));
          return elsewhere.length ? `<span class="chip warn" title="The same picture is in another frame too">⚠ also in ${[...new Set(elsewhere.map(d => MONTHS[d.month]))].join(", ")}</span>` : "";
        })()}<span class="chip ${g[0]}" title="Print resolution in this frame">${f.ppi} ppi · ${g[1]}</span>${whole ? `<span class="chip info">whole photo</span>` : f.cut >= 30 ? `<span class="chip warn" title="Share of the photo cut off by the frame shape. Choose a Whole photo option to keep all of it.">cuts ${f.cut}%</span>` : ""}</div>` : ""}
    </div>`;
  };
  const month = (mo) => {
    const m = mo.month, used = new Set(P.plan[m].filter(Boolean).map(x => x.file));
    return `<div class="pmonth" data-drop-m="${m}" style="--c:${MC[m]}">
      <h4>${MONTHS[m]} <span>${mo.pictures.length} photo${mo.pictures.length === 1 ? "" : "s"}</span> <button class="btn small addbtn" data-add="${m}">＋ Add photos</button></h4>
      <div class="frames">${slot(m, 0)}<div class="smalls">${slot(m, 1)}${slot(m, 2)}</div></div>
      ${mo.pictures.length ? `<div class="pool">${mo.pictures.map(p => `
        <figure class="${used.has(p.file) ? "used" : ""} ${p.dups ? "dup" : ""}" title="${esc(p.file)} – drag onto a frame or another month, or click it and then click a frame" data-drag-m="${m}" data-drag-file="${esc(p.file)}">
          ${p.dups ? `<span class="dupbadge">⚠ duplicate</span>` : ""}
          <button class="figdel" data-del="${esc(p.rel)}" draggable="false" title="Remove this photo (it can be restored)" aria-label="Remove ${esc(p.file)}">🗑</button>
          <img draggable="false" ${photo(S.year, p.rel)} alt="">
          <figcaption>${esc(p.file)}<small>${esc(p.w)}×${esc(p.h)}</small>
            ${p.issues.map(i => `<small class="iss ${i.level}">${esc(i.text)}</small>`).join("")}
            ${(p.dups || []).map(d => `<small class="iss warn">${d.kind === "exact" ? "Same file as" : d.kind === "similar" ? "Same picture as" : "Very similar to"} ${d.month === m ? "" : monthLabel(d.month) + ": "}${esc(d.file)}</small>`).join("")}${["low", "poor"].includes(p.fit[0].grade) ? `<small class="iss warn">Small: ${p.fit[0].ppi} ppi in the big frame</small>` : ""}${!used.has(p.file) ? `<small class="iss info">Not used</small>` : ""}</figcaption>
        </figure>`).join("")}</div>` : `<p class="empty" style="padding:14px">No photos yet.</p>`}
    </div>`;
  };
  el.innerHTML = shell(PICTURES, "Pictures for each month",
    "Press Add photos on a month, or drag photos from your computer onto it. Each photo is turned upright, cropped to its frame and checked for sharp printing. Below you see how each frame will look.",
    `<div class="picbar">
       <div><b>Your photos stay on this device</b><div class="muted">They are kept in this browser and never uploaded.</div></div>
       <span><button class="btn ghost small ${S.picsCompact ? "on" : ""}" id="compact" title="Show only the frames, so all 12 months fit on the screen for dragging">▦ ${S.picsCompact ? "Full view" : "Compact view"}</button>
         <button class="btn ghost small" id="binopen">🗑 Removed photos${removed.length ? ` (${removed.length})` : ""}</button></span>
     </div>
     <div class="styles" role="radiogroup" aria-label="Photo style">${P.styles.map(st => `
       <button class="stylecard ${P.style === st ? "on" : ""}" data-style="${st}" role="radio" aria-checked="${P.style === st}">
         <span class="mini st-${st}"><i></i><i></i><i></i></span><b>${STYLE_INFO[st][0]}</b><small>${STYLE_INFO[st][1]}</small></button>`).join("")}
       <label class="ovtoggle" title="A photo banner (the month's big photo) on every month of the year overview slide">🗓 Year overview:
         <select id="ovphotos">${[["whole", "Whole photos"], ["fill", "Filled banners (cropped)"], ["none", "No photos"]].map(([v, t]) => `<option value="${v}" ${P.overview === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
       ${P.style === "scrapbook" ? `<button class="btn ghost small" id="shuffle" title="Give every photo a new tilt">🎲 Shuffle tilts</button>` : ""}</div>
     <div class="summary" style="margin-top:14px"><span class="chip info">${total} photos found</span><span class="chip ok">${filled} of 36 frames filled</span>
       ${soft ? `<span class="chip warn">${soft} may print soft</span>` : ""}
       ${P.dupPairs.length ? `<button class="chip dupchip" id="dupreview" title="Photos that are the same picture, in this or another month">⚠ ${P.dupPairs.length} possible duplicate${P.dupPairs.length === 1 ? "" : "s"} · Review</button>` : ""}</div>
     ${total ? "" : `<div class="firstpics">${cast(tile("robot", "architecture"), tile("person", "architecture"))}<div><b>Add your first photos</b><span>Press Add photos on any month to begin. Three photos fill a month, and you can leave a month for later.</span></div></div>`}
     <p class="note blue">Spare photos wait in the tray at the bottom: drag one onto any frame of any month. On a phone, tap a photo and then tap a frame. Drag a frame onto the tray to take its photo out. "Crop: smart" keeps the most interesting part of the photo in view; choose top, bottom and so on to change it.</p>
     <div class="pgrid st-${esc(P.style)} ${S.picsCompact ? "compact" : ""}">${P.months.map(month).join("")}</div>
     <div class="approve" >
       <label><input type="checkbox" id="use" ${P.use ? "checked" : ""}> Put these photos into the calendar</label>
       <button class="btn" id="psave">${P.saved ? "Saved ✓ Save again" : "Save picture choices"}</button></div>
     ${trayHtml}`,
    `<button class="btn ghost" id="back">← Back</button><button class="btn gold" id="next" ${P.saved ? "" : "disabled"}>Build →</button>`);
  const dirty = () => { S.pics.saved = false; $("#next").disabled = true; $("#psave").textContent = "Save picture choices"; };
  const redraw = () => { const y = window.scrollY; drawPictures(el); window.scrollTo(0, y); };
  // Put a photo in frame k of month m; if it was in another frame of that month, the two swap
  // (always S.pics: a rescan replaces it while this screen is open)
  const assign = (m, k, file) => {
    const plan = S.pics.plan, tilt = (j) => (plan[m][j] && typeof plan[m][j].rot === "number" ? plan[m][j].rot : monthTilts()[j]);
    const rk = tilt(k);
    const other = plan[m].findIndex((x, j) => j !== k && x && x.file === file);
    if (other >= 0) { const ro = tilt(other); plan[m][other] = plan[m][k] ? { ...plan[m][k], rot: ro } : null; }
    plan[m][k] = file ? { file, focus: (plan[m][k] && plan[m][k].focus) || "smart", rot: rk } : null;
  };
  const firstEmpty = (m) => S.pics.plan[m].findIndex(x => !x);
  // Read the photos again but keep the frame choices made on screen
  const refresh = async () => {
    const old = S.pics.plan, use = S.pics.use;
    const N = await api("pictures", { year: S.year });
    N.plan = N.plan.map((row, m) => {
      const names = new Set(N.months[m].pictures.map(p => p.file));
      const kept = old[m].map(x => (x && names.has(x.file) ? x : null));
      return kept.some(Boolean) ? kept : row;
    });
    N.use = use; N.style = S.pics.style; N.overview = S.pics.overview; N.saved = false; S.pics = N; ensureTilts(N.plan);
    return N;
  };
  el.querySelectorAll("select[data-f]").forEach(sel => sel.onchange = () => {
    const m = +sel.dataset.m, k = +sel.dataset.k;
    if (sel.dataset.f === "file") assign(m, k, sel.value);
    else S.pics.plan[m][k].focus = sel.value;
    redraw(); dirty();
  });

  // ----- Moving photos inside the app: drag with the mouse (pointer events), or click a photo then click a frame.
  // src: { m, file } for a photo in a month (-1 = Library), or { removed: rel } for one in the Removed tab.
  const placeInternal = async (src, m, k) => {
    S.pick = null; document.body.classList.remove("picking");
    if (src.removed) {
      const r = await api("picturesRestore", { year: S.year, rel: src.removed });
      const back = r.restoredTo, fromFolder = back.split("/")[0], file = back.split("/").pop();
      const fromM = fromFolder === "Library" ? -1 : parseInt(fromFolder, 10) - 1;
      if (m === -1 || m === fromM) { await refresh(); if (m >= 0) { const s = k !== null ? k : firstEmpty(m); if (s >= 0) assign(m, s, file); } redraw(); dirty(); return toast(`${file} is back${m >= 0 ? " in " + MONTHS[m] : " as a spare photo"}`); }
      src = { m: fromM, file };
    }
    if (src.m === m) {
      if (k === null) { redraw(); return; }
      assign(m, k, src.file); redraw(); dirty(); return toast(`${MONTHS[m]}: ${src.file} → ${P.frames[k].label.toLowerCase()}`);
    }
    const r = await api("picturesMove", { year: S.year, fromMonth: src.m, file: src.file, toMonth: m });
    if (src.m >= 0) S.pics.plan[src.m] = S.pics.plan[src.m].map(x => (x && x.file === src.file ? null : x));
    await refresh();
    if (m >= 0) { const slot = k !== null ? k : firstEmpty(m); if (slot >= 0) assign(m, slot, r.file); }
    redraw(); dirty();
    toast(m === -1 ? `${src.file} is now in the Library (not used in any month)` : `Moved ${src.file} from ${monthLabel(src.m)} to ${MONTHS[m]}`);
  };
  const zoneAt = (x, y) => { const t = document.elementFromPoint(x, y); return t && t.closest("[data-drop-m]"); };
  const zoneTarget = (z) => ({ m: +z.dataset.dropM, k: z.dataset.dropK === undefined ? null : +z.dataset.dropK });
  const srcOf = (item) => (item.dataset.dragRemoved ? { removed: item.dataset.dragRemoved } : { m: +item.dataset.dragM, file: item.dataset.dragFile });
  el.querySelectorAll("[data-drag-file],[data-drag-removed]").forEach(item => {
    item.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("button,select,input")) return;
      e.preventDefault(); // no text selection, no native image drag
      const sx = e.clientX, sy = e.clientY, src = srcOf(item);
      let ghost = null, over = null;
      const move = (ev) => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          const img = item.querySelector("img");
          ghost = document.createElement("div"); ghost.className = "dragghost";
          ghost.innerHTML = img ? `<img src="${img.src}" alt="">` : "";
          document.body.appendChild(ghost); document.body.classList.add("dragging");
        }
        ghost.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 12}px)`;
        const z = zoneAt(ev.clientX, ev.clientY);
        if (z !== over) { if (over) over.classList.remove("over"); over = z; if (over) over.classList.add("over"); }
        dragScroll.y = ev.clientY; dragScroll.at = Date.now();
        if (!dragScroll.on) { dragScroll.on = true; requestAnimationFrame(dragScrollTick); }
      };
      const up = async (ev) => {
        document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
        if (over) over.classList.remove("over");
        if (ev.type === "pointercancel") { if (ghost) ghost.remove(); document.body.classList.remove("dragging"); return; } // the finger was scrolling
        if (!ghost) { // a click: pick the photo up, then click a frame
          const same = S.pick && JSON.stringify(S.pick) === JSON.stringify(src);
          const frame = item.closest(".frame[data-drop-m]");
          if (S.pick && !same && frame) { // a photo is picked up and this is a filled frame: put it here
            const t = zoneTarget(frame), picked = S.pick; hidePickBanner();
            try { await placeInternal(picked, t.m, t.k); } catch (err) { toast(err.message, true); }
            return;
          }
          S.pick = same ? null : src;
          document.body.classList.toggle("picking", !!S.pick);
          el.querySelectorAll(".picked").forEach(x => x.classList.remove("picked"));
          if (S.pick) { item.classList.add("picked"); showPickBanner(); } else hidePickBanner();
          return;
        }
        ghost.remove(); document.body.classList.remove("dragging"); dragScroll.at = 0;
        const z = zoneAt(ev.clientX, ev.clientY);
        if (!z) return;
        const t = zoneTarget(z);
        try { await placeInternal(src, t.m, t.k); } catch (err) { toast(err.message, true); try { await refresh(); redraw(); } catch {} }
      };
      document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
    });
  });
  // click a frame (or the tray) while a photo is picked up
  el.querySelectorAll("[data-drop-m]").forEach(z => z.addEventListener("click", async (e) => {
    if (!S.pick || e.target.closest("button,select,input,[data-drag-file],[data-drag-removed]")) return;
    e.preventDefault(); e.stopPropagation();
    const t = zoneTarget(z), src = S.pick; hidePickBanner();
    try { await placeInternal(src, t.m, t.k); } catch (err) { toast(err.message, true); }
  }));
  const pickName = () => (S.pick ? (S.pick.file || S.pick.removed.split(/[\\/]/).pop()) : "");
  function showPickBanner() {
    let b = document.getElementById("pickbanner");
    if (!b) { b = document.createElement("div"); b.id = "pickbanner"; document.body.appendChild(b); }
    b.innerHTML = `📌 Click a frame to put <b>${esc(pickName())}</b> there${S.pick.removed ? "" : ", or the tray to make it a spare"} · <button id="pickcancel">Cancel (Esc)</button>`;
    b.querySelector("#pickcancel").onclick = () => { hidePickBanner(); redraw(); };
  }
  function hidePickBanner() { S.pick = null; document.body.classList.remove("picking"); const b = document.getElementById("pickbanner"); if (b) b.remove(); }
  if (S.pick) { document.body.classList.add("picking"); showPickBanner(); }
  if (!pickEscBound) { pickEscBound = true; document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.pick) { S.pick = null; document.body.classList.remove("picking"); const b = document.getElementById("pickbanner"); if (b) b.remove(); document.querySelectorAll(".picked").forEach(x => x.classList.remove("picked")); } }); }

  // ----- Photos from this device: chosen with a button, or dragged in from another window
  const addFiles = async (files, m, k) => {
    const added = [], skipped = [], year = S.year;
    try {
      for (const file of files) {
        toast(`Adding photo ${added.length + skipped.length + 1} of ${files.length}…`);
        try { added.push((await api("pictureAdd", { year, month: m, file })).file); } catch (e) { skipped.push(`${file.name} (${e.message})`); }
      }
      if (added.length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // ask the browser not to clear the photos
      if (S.step !== PICTURES || S.year !== year) return toast(`${added.length} photo${added.length === 1 ? "" : "s"} added for ${year}`);
      await refresh();
      if (m >= 0) {
        const names = [...added];
        if (k !== null && names.length) assign(m, k, names.shift());
        for (const n of names) { const slot = firstEmpty(m); if (slot < 0) break; assign(m, slot, n); }
      } else { S.trayClosed = false; S.trayTab = "spare"; }
      redraw(); dirty();
      const fresh = new Set(added.map(n => `${folderData(m).folder}/${n}`)), isFresh = (rel) => fresh.has(rel);
      const newDups = S.pics.dupPairs.filter(pr => isFresh(pr.a) || isFresh(pr.b));
      if (newDups.length) dupDialog(newDups, isFresh, el, refresh, redraw, dirty);
      toast(`${added.length} photo${added.length === 1 ? "" : "s"} added to ${monthLabel(m)}${skipped.length ? ". Skipped: " + skipped.join(", ") : ""}`, skipped.length > 0);
    } catch (e) { toast(e.message, true); }
  };
  const choose = (m, k) => chooseFiles("image/*", k === null, (files) => addFiles(files, m, k));
  el.querySelectorAll("[data-add]").forEach(b => b.onclick = (e) => { e.stopPropagation(); choose(+b.dataset.add, null); });
  el.querySelectorAll(".frame[data-drop-k]").forEach(f => {
    if (f.querySelector("img")) return;
    f.tabIndex = 0; f.setAttribute("role", "button");
    const add = () => { if (!S.pick) { const t = zoneTarget(f); choose(t.m, t.k); } };
    f.addEventListener("click", add);
    f.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); add(); } };
  });
  const accepts = (e) => [...e.dataTransfer.types].includes("Files");
  el.querySelectorAll("[data-drop-m]").forEach(z => {
    z.ondragover = (e) => { if (!accepts(e)) return; e.preventDefault(); e.stopPropagation(); z.classList.add("over"); e.dataTransfer.dropEffect = "copy"; };
    z.ondragleave = (e) => { if (!z.contains(e.relatedTarget)) z.classList.remove("over"); };
    z.ondrop = (e) => {
      e.preventDefault(); e.stopPropagation(); z.classList.remove("over"); document.body.classList.remove("dragging");
      const t = zoneTarget(z), files = [...e.dataTransfer.files];
      if (files.length) addFiles(files, t.m, t.k);
    };
  });
  $("#use").onchange = dirty;
  $("#ovphotos").onchange = (e) => { S.pics.overview = e.target.value; dirty(); };
  el.querySelectorAll("[data-del]").forEach(btn => {
    btn.onmousedown = (e) => e.stopPropagation();
    btn.onclick = async (e) => {
      e.preventDefault(); e.stopPropagation();
      const rel = btn.dataset.del, file = rel.split(/[\\/]/).pop(), mo = /^Library/.test(rel) ? "the Library" : MONTHS[parseInt(rel, 10) - 1];
      const ok = await confirmBox("Remove this photo?",
        `<img class="cimg" ${photo(S.year, rel)} alt=""><p><b>${esc(file)}</b> leaves ${esc(mo)}. It goes to the <b>🗑 Removed</b> tab of the photo tray, where you can bring it back or delete it for good.</p>`, "🗑 Remove");
      if (!ok) return;
      try { await api("picturesRemove", { year: S.year, rel }); await refresh(); redraw(); dirty(); toast(`Removed ${file}. It's in the tray's 🗑 Removed tab.`); }
      catch (err) { toast(err.message, true); }
    };
  });
  el.querySelectorAll(".ttab").forEach(b => b.onclick = (e) => { e.stopPropagation(); S.trayTab = b.dataset.tab; S.trayClosed = false; redraw(); });
  el.querySelectorAll(".tray [data-restore]").forEach(b => b.onclick = async (e) => {
    e.stopPropagation(); const r = removed[+b.dataset.restore];
    try { await api("picturesRestore", { year: S.year, rel: r.rel }); await refresh(); redraw(); dirty(); toast(`${r.file} is a spare photo again`); } catch (err) { toast(err.message, true); }
  });
  // A finished calendar that shows a deleted photo goes too, or the photo would still be in the studio
  const gone = (d) => { if (d.calendars) { S.build = null; S.preview = null; } return d.calendars ? "Deleted for good. Build the calendar again to get a new file." : "Deleted for good"; };
  el.querySelectorAll(".tray [data-purge]").forEach(b => b.onclick = async (e) => {
    e.stopPropagation(); const r = removed[+b.dataset.purge];
    if (!(await confirmBox("Delete for good?", `<img class="cimg" ${photo(S.year, r.rel)} alt=""><p><b>${esc(r.file)}</b> will be deleted from the studio, with any finished ${S.year} calendar that shows it. Your own copy, and files you downloaded, are not touched. This can't be undone.</p>`, "Delete for good", true))) return;
    try { const d = await api("picturesPurge", { year: S.year, rels: [r.rel] }); await refresh(); redraw(); toast(gone(d)); } catch (err) { toast(err.message, true); }
  });
  $("#emptybin") && ($("#emptybin").onclick = async (e) => {
    e.stopPropagation();
    if (!(await confirmBox("Empty the bin?", `<p>All <b>${removed.length}</b> removed photo${removed.length === 1 ? "" : "s"} for ${S.year} will be deleted from the studio, with any finished ${S.year} calendar that shows them. Your own copies, and files you downloaded, are not touched. This can't be undone.</p>`, "Delete all for good", true))) return;
    try { const d = await api("picturesPurge", { year: S.year, rels: removed.map(r => r.rel) }); await refresh(); redraw(); toast(gone(d)); } catch (err) { toast(err.message, true); }
  });
  $("#compact").onclick = () => { S.picsCompact = !S.picsCompact; redraw(); };
  $("#traytoggle").onclick = (e) => { e.stopPropagation(); S.trayClosed = !S.trayClosed; el.querySelector(".tray").classList.toggle("closed", S.trayClosed); e.target.textContent = S.trayClosed ? "▲ Show" : "▼ Hide"; };
  $("#binopen").onclick = () => { S.trayTab = "removed"; S.trayClosed = false; redraw(); el.querySelector(".tray").scrollIntoView({ block: "end", behavior: "smooth" }); };
  $("#dupreview") && ($("#dupreview").onclick = () => dupDialog(S.pics.dupPairs, null, el, refresh, redraw, dirty));
  el.querySelectorAll("[data-style]").forEach(b => b.onclick = () => { S.pics.style = b.dataset.style; redraw(); dirty(); });
  $("#shuffle") && ($("#shuffle").onclick = () => { ensureTilts(S.pics.plan, true); redraw(); dirty(); toast("New tilts"); });
  $("#psave").onclick = async () => {
    try { await api("picturesSave", { year: S.year, plan: P.plan, use: $("#use").checked, style: P.style, overview: P.overview }); P.saved = true; P.use = $("#use").checked; S.build = null; toast(P.use ? "Picture choices saved" : "Saved: frames will be left empty"); drawPictures(el); }
    catch (e) { toast(e.message, true); }
  };
  $("#back").onclick = () => go(REVIEW);
  $("#next").onclick = () => go(BUILD);
}

// ---------- Stage 5: build
// Print setup: paper size and the top binding margin (kept in the settings for every build)
function printPanel() {
  const P = S.print;
  if (!P) return `<div class="printbox">${rings(true)}</div>`;
  const p = P.print, g = P.geometry, small = p.paper === "A6" ? "very" : p.paper === "A5" ? "fairly" : "";
  const page = (paper) => { // a little page drawing with the binding strip
    const x = P.papers.find(q => q.id === paper), w = 74 * (x.id === "A3" ? 1 : x.id === "A4" ? 0.84 : x.id === "A5" ? 0.7 : 0.58);
    return `<span class="pg" style="width:${w}px;height:${w / 1.414}px"></span>`;
  };
  return `<div class="printbox">
    <h3>Print setup</h3>
    <div class="papers" role="radiogroup" aria-label="Paper size">${P.papers.map(x => `
      <button class="paper ${p.paper === x.id ? "on" : ""}" data-paper="${x.id}" role="radio" aria-checked="${p.paper === x.id}">${page(x.id)}<b>${x.id}</b><small>${esc(x.label.replace(/^A\d /, ""))}</small></button>`).join("")}</div>
    <div class="bindrow">
      <label class="bindtoggle"><input type="checkbox" id="bindtop" ${p.binding === "top" ? "checked" : ""}> Spiral binding at the top</label>
      <label class="bindmm ${p.binding === "top" ? "" : "off"}">Keep the top <input type="number" id="bindmm" min="3" max="40" step="1" value="${p.bindingMm}"> mm free for the binding holes</label>
    </div>
    <div class="pageviz"><div class="sheetviz ${p.binding === "top" ? "bound" : ""}" style="--bind:${(g.oyMm / g.hMm * 100).toFixed(1)}%">
      ${p.binding === "top" ? `<div class="holes">${"<i></i>".repeat(14)}</div>` : ""}<div class="content" style="--s:${(g.s * 100).toFixed(1)}%"></div></div>
      <p class="muted">${p.binding === "top" ? `The top ${p.bindingMm} mm stays empty for the spiral; the page content is scaled to ${Math.round(g.s * 100)}% and centred below it, so nothing is stretched.` : "No binding margin: the content fills the page with a 6 mm edge."}
      ${small ? `<br><b class="badc">On ${p.paper} the text is ${small} small: holiday names print at about ${(9 * g.f).toFixed(1)} pt and the year overview even smaller.</b>` : ""}</p></div>
  </div>`;
}
async function loadPrint(el) {
  try { S.print = await api("printGet"); } catch (e) { return toast(e.message, true); }
  if (S.step === BUILD) stageBuild(el);
}
async function savePrint(el, change) {
  const p = { ...S.print.print, ...change };
  try { S.print = await api("printSet", p); S.build = null; S.preview = null; stageBuild(el); toast(`Print setup: ${S.print.print.paper}${S.print.print.binding === "top" ? `, ${S.print.print.bindingMm} mm binding margin` : ", no binding margin"}`); }
  catch (e) { toast(e.message, true); }
}
function stageBuild(el) {
  if (!S.print) loadPrint(el);
  const r = S.build, n = S.status.slides;
  el.innerHTML = shell(BUILD, "Build the calendar",
    `Makes a PowerPoint file for ${S.year}: ${n} landscape pages, sized for the paper below. The studio then opens the file again and checks it.`,
    `${printPanel()}<div class="press"><button class="big" id="go" ${S.approved ? "" : "disabled"}><span>${r ? "Build<br>again" : "Build<br>" + S.year}</span></button>
       ${S.approved ? "" : `<p class="note" style="margin-top:20px">Approve the dates first (stage 3).</p>`}</div>
     <div class="results">${r ? `
       <div class="rcard"><span class="kicker">${esc(r.title)}</span><h3>${esc(r.name)}</h3><div class="muted">${(r.size / 1048576).toFixed(1)} MB. Kept in this browser until you download it.</div>
         <ul class="checks">
           <li class="${r.check.slides === n ? "" : "bad"}">${r.check.slides} pages: cover, year overview, 12 months and the back page</li>
           <li class="${r.check.missing.length ? "bad" : ""}">${r.check.missing.length ? "Missing: " + esc(r.check.missing.join(", ")) : "Every approved date is in the file"}</li>
           <li class="${r.check.pictureFrames === S.status.frames ? "" : "bad"}">${r.check.photos ? `${r.check.photos} of ${S.status.frames} picture frames filled` : "No photos: the frames are empty for you to fill"}</li>
           <li>${esc(r.print.label)} landscape${r.print.binding === "top" ? `, top ${r.print.bindingMm} mm left free for the binding` : ""}</li>
           ${(r.check.props || []).map(p => `<li class="${p.ok ? "" : "bad"}">${esc(p.text)}</li>`).join("")}
         </ul></div>` : ""}</div>`,
    `<button class="btn ghost" id="back">← Back</button><span>${r ? `<button class="btn ghost" id="save">Download</button> ` : ""}<button class="btn gold" id="next" ${r && r.check.ok ? "" : "disabled"}>Preview and print →</button></span>`);
  $("#back").onclick = () => go(PICTURES);
  $("#save") && ($("#save").onclick = () => saveFile(current()));
  $("#next").onclick = () => { S.preview = null; go(PREVIEW); };
  el.querySelectorAll("[data-paper]").forEach(b => b.onclick = () => {
    const x = S.print.papers.find(q => q.id === b.dataset.paper);
    savePrint(el, { paper: x.id, bindingMm: x.bindMm });
  });
  $("#bindtop") && ($("#bindtop").onchange = (e) => savePrint(el, { binding: e.target.checked ? "top" : "none" }));
  $("#bindmm") && ($("#bindmm").onchange = (e) => savePrint(el, { bindingMm: Number(e.target.value) }));
  $("#go").onclick = async () => {
    const btn = $("#go"); btn.disabled = true; btn.classList.add("busy"); btn.querySelector("span").innerHTML = "Building…";
    const at = chosen();
    try { const done = await api("build", current(), (n, all) => { btn.querySelector("span").innerHTML = `Photo<br>${n} of ${all}`; }); if (at === chosen()) { S.build = done; S.preview = null; } toast("Built and checked"); }
    catch (e) { toast(e.message, true); }
    if (S.step === BUILD) render();
  };
}

// ---------- Stage 6: preview and print
const current = () => ({ year: S.year, calendar: S.cal, region: calRegion() });
async function saveFile(which) {
  try { const f = await api("calendar", which); download(f.blob, f.name); toast(`${f.name} is in your downloads`); } catch (e) { toast(e.message, true); }
}
async function stagePreview(el) {
  const pv = S.preview;
  if (!S.print) try { S.print = await api("printGet"); } catch {}
  const pr = (S.build && S.build.print) || (S.print && S.print.print) || { paper: "A4", binding: "none" };
  const todo = (key, text) => `<label><input type="checkbox" data-todo="${key}" ${localStorage.getItem(`todo-${S.year}-${key}`) ? "checked" : ""}> <span>${text}</span></label>`;
  el.innerHTML = shell(PREVIEW, "Preview and print", "Look through the calendar, then print it here or download the PowerPoint file.",
    `<div class="finale" aria-hidden="true">${["strategy", "architecture", "governance", "ai"].map(w => `<span>${tile("robot", w)}${tile("person", w)}</span>`).join("")}</div>
     ${pv ? (pv.error ? `<p class="note">${esc(pv.error)}</p>` : `<h3 style="margin:18px 0 0">${esc(pv.title)}</h3><div class="gallery" id="gallery"></div>`) : `${rings()}<p class="empty">Drawing the pages…</p>`}
     <div class="takeaway"><div><button class="btn gold" id="print" ${pv && !pv.error ? "" : "disabled"}>🖨 Print or save as PDF</button><small>From this page. No other program needed.</small></div>
       <div><button class="btn" id="save">⬇ Download for PowerPoint</button><small>To change the calendar, or for a print shop.</small></div></div>
    <div class="todo">
      <div class="tcard" style="--c:${SAGAI.architecture}"><h4><em>1</em>Check</h4>
        ${todo("chk1", "Look through every month. Click a page to make it bigger.")}
        ${todo("chk2", "Compare the public holidays with your government's list once more.")}
        ${todo("chk3", "Fill any empty frame in the Pictures stage. An empty frame prints as a grey box.")}</div>
      <div class="tcard" style="--c:${SAGAI.strategy}"><h4><em>2</em>Print on ${esc(pr.paper)}</h4>
        ${todo("print1", `Choose paper ${esc(pr.paper)}, landscape, and 100% size (“Actual size”). Turn off headers and footers.`)}
        ${todo("print2", "Print one month first and check the edges and the colours.")}
        ${todo("print3", "For a print shop: choose “Save as PDF” as the printer, and ask for 100% size.")}
        ${pr.binding === "top" ? todo("print4", `Ask for spiral binding along the long top edge. The top ${esc(pr.bindingMm)} mm is free for the holes.`) : ""}</div>
      <div class="tcard" style="--c:${SAGAI.ai}"><h4><em>3</em>If you change it in PowerPoint</h4>
        <p style="margin:0 0 10px;font-size:14px;line-height:1.5">PowerPoint may open the file in Protected View: press Enable Editing. When you save, PowerPoint writes your Office user name into the file. To share it with your chosen author instead, choose the saved file here and you get a corrected copy. A photo you inserted in PowerPoint keeps its own details, such as the place where it was taken.</p>
        <button class="btn small" id="fixauthor">Set the author again</button></div>
    </div>`,
    `<button class="btn ghost" id="back">← Back</button><span></span>`);
  $("#back").onclick = () => go(BUILD);
  $("#save").onclick = () => saveFile(current());
  $("#print").onclick = () => printPages(pv).catch(e => toast(e.message, true));
  $("#fixauthor").onclick = () => chooseFiles(".pptx", false, async ([file]) => {
    try { const r = await api("fixAuthor", { file }); download(r.blob, r.name); toast(`Author is ${r.author}. The corrected copy is in your downloads.`); } catch (e) { toast(e.message, true); }
  });
  el.querySelectorAll("[data-todo]").forEach(cb => cb.onchange = () => {
    const k = `todo-${S.year}-${cb.dataset.todo}`; cb.checked ? localStorage.setItem(k, "1") : localStorage.removeItem(k);
    if ([...el.querySelectorAll("[data-todo]")].every(x => x.checked)) confetti();
  });
  if (pv && !pv.error) pv.pages.forEach((page, i) => {
    const b = document.createElement("button");
    b.className = "sheetpage"; b.setAttribute("aria-label", `Page ${i + 1} of ${pv.pages.length}: make it bigger`); b.onclick = () => bigPage(pv, i);
    $("#gallery").append(b); showPage(b, page, pv);
  });
  if (!pv) {
    let done;
    const run = S.drawing = (S.drawing || 0) + 1; // only the newest drawing counts
    try { done = await api("preview", current()); } catch (e) { done = { error: e.message }; }
    if (S.step === PREVIEW && run === S.drawing) { S.preview = done; stagePreview(el); if (!done.error) confetti(); }
  }
}
// Put a page into a box and scale it to the box's width
const pageSize = new ResizeObserver((list) => { for (const x of list) if (x.target.firstElementChild) x.target.firstElementChild.style.transform = `scale(${x.contentRect.width / Number(x.target.dataset.w)})`; });
function showPage(holder, page, pv) {
  holder.dataset.w = pv.w; holder.style.aspectRatio = `${pv.w} / ${pv.h}`;
  holder.replaceChildren(page); pageSize.observe(holder);
  if (!page.dataset.fitted) { shrinkTexts(page); page.dataset.fitted = "1"; }
}
function bigPage(pv, start) {
  let i = start;
  const d = document.createElement("div"), before = document.activeElement;
  d.className = "sheet bigpage"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "Calendar page");
  d.innerHTML = `<div class="bigbox"></div><div class="bigbtns"><button class="round" data-b="-1" aria-label="Previous page">‹</button><button class="round" data-b="1" aria-label="Next page">›</button><button class="round shut" data-b="0" aria-label="Close">✕</button></div>`;
  const show = () => showPage($(".bigbox", d), pv.pages[i].cloneNode(true), pv);
  const move = (n) => { if (!n) { d.remove(); document.removeEventListener("keydown", key); if (before) before.focus(); return; } i = (i + n + pv.pages.length) % pv.pages.length; show(); };
  const key = (e) => { const n = { Escape: 0, ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n !== undefined) move(n); };
  $(".bigbox", d).style.width = `min(calc(100vw - 32px), calc((100vh - 150px) * ${pv.w / pv.h}))`;
  d.onclick = (e) => { if (e.target === d) move(0); };
  d.querySelectorAll("[data-b]").forEach(b => b.onclick = () => move(+b.dataset.b));
  document.addEventListener("keydown", key); document.body.append(d); show(); $(".shut", d).focus();
}
// Print the pages at their true size, or save them as a PDF from the print window
async function printPages(pv) {
  let out = $("#printout");
  if (out) out.remove();
  out = document.createElement("div"); out.id = "printout";
  const style = document.createElement("style"), mm = (v) => `${(v * 25.4 / 96).toFixed(2)}mm`;
  style.textContent = `@page { size: ${mm(pv.w)} ${mm(pv.h)}; margin: 0 }`;
  const pages = pv.pages.map(p => { const c = p.cloneNode(true); c.style.transform = ""; return c; });
  out.append(style, ...pages); document.body.append(out);
  await Promise.all([...out.querySelectorAll("img")].map(i => i.decode().catch(() => {})));
  const title = document.title;
  document.title = `${pv.title} ${S.year}`; // the browser offers this as the PDF's name
  window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
  window.print();
}

// ---------- Confetti in the month colours
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = $("#confetti"), ctx = cv.getContext("2d");
  cv.width = innerWidth; cv.height = innerHeight;
  const P = Array.from({ length: 160 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.5, w: 6 + Math.random() * 8, h: 8 + Math.random() * 10,
    vy: 2 + Math.random() * 3, vx: -1 + Math.random() * 2, r: Math.random() * 6, vr: -0.1 + Math.random() * 0.2, c: MC[Math.floor(Math.random() * 12)] }));
  let f = 0;
  (function tick() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    P.forEach(p => { p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
    if (++f < 240) requestAnimationFrame(tick); else ctx.clearRect(0, 0, cv.width, cv.height);
  })();
}

window.addEventListener("dragover", (e) => { e.preventDefault(); dragScroll.y = e.clientY; dragScroll.at = Date.now(); if (!dragScroll.on) { dragScroll.on = true; requestAnimationFrame(dragScrollTick); } });
// Scroll the page while dragging near the top or bottom edge (above the photo tray)
const dragScroll = { y: 0, at: 0, on: false };
function dragScrollTick() {
  if (Date.now() - dragScroll.at > 250) { dragScroll.on = false; return; }
  const tray = document.querySelector(".tray:not(.closed)"), bottom = tray ? tray.getBoundingClientRect().top : innerHeight;
  const y = dragScroll.y, zone = 90;
  if (y < zone) scrollBy(0, -Math.ceil((zone - y) / 4));
  else if (y > bottom - zone && y < bottom + 10) scrollBy(0, Math.ceil((y - (bottom - zone)) / 4));
  requestAnimationFrame(dragScrollTick);
}
window.addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer.files.length) toast("Drop photos onto a month or a frame in the Pictures stage", true); });

// ---------- Settings and About
const SH = { tab: "settings" };
function openSheet(tab) { SH.tab = tab || SH.tab; $("#sheet").hidden = false; document.body.style.overflow = "hidden"; drawSheet(); $("#sheet-x").focus(); }
function closeSheet() { $("#sheet").hidden = true; document.body.style.overflow = ""; }
async function drawSheet() {
  document.querySelectorAll("#sheet-tabs [data-sheet]").forEach(b => b.classList.toggle("on", b.dataset.sheet === SH.tab));
  const body = $("#sheet-body");
  body.innerHTML = rings(true);
  try { const st = await api("settingsGet"); $("#ver").textContent = "Version " + st.version; SH.tab === "about" ? drawAbout(body, st) : drawSettings(body, st); }
  catch (e) { body.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
}
function drawSettings(body, st) {
  const s = st.settings;
  body.innerHTML = `<form class="form" id="sform">
      <label><span>Name on the cover</span><input name="calendarName" maxlength="60" value="${esc(s.calendarName)}" placeholder="Calendar"><small>For example "The Merriday Family". Build again to apply.</small></label>
      <label><span>Author in the file details</span><input name="author" maxlength="80" value="${esc(s.author)}" required><small>Shown in the properties of your calendar file. Change it to your own name if you like. Build again to apply.</small></label>
      <div class="actions"><span></span><button class="btn gold" type="submit">Save settings</button></div>
    </form>
    <h3>Your photos and calendars</h3>
    <p class="muted">They are kept in this browser, on this device. Clearing the browser's data removes them, so download your finished calendar. On a shared computer, delete everything when you have finished.</p>
    <button class="btn danger small" id="wipe">Delete everything from this browser</button>`;
  $("#sform").onsubmit = async (e) => {
    e.preventDefault();
    try { await api("settingsSave", Object.fromEntries(new FormData(e.target).entries())); S.status = await api("status"); toast("Settings saved"); drawSheet(); } catch (err) { toast(err.message, true); }
  };
  $("#wipe").onclick = async () => {
    if (!(await confirmBox("Delete everything?", "<p>All photos, dates, settings and calendars in the studio will be deleted from this browser. Files you downloaded, and your own copies of the photos, are not touched. This can't be undone.</p>", "Delete everything", true))) return;
    try { await api("deleteEverything"); Object.keys(localStorage).filter(k => k.startsWith("todo-")).forEach(k => localStorage.removeItem(k)); location.reload(); } catch (err) { toast(err.message, true); }
  };
}
const REPO = "https://github.com/AquasilaAdmin/Sagai_Calendar_Studio";
function drawAbout(body, st) {
  const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  body.innerHTML = `<div class="about"><div class="hero" id="abouthero"></div>
    <h3>Sagai Calendar Studio ${esc(st.version)}</h3>
    <p>A free tool that turns your photos into a printed calendar.</p>
    <p>${NAME_MEANING}</p>
    <p><b>Your calendar is yours.</b> Your photos, dates and finished files stay on this device. The studio has no account, no tracking and no AI.</p>
    <p><b>Owner and publisher:</b> Aquasila Pty Ltd. The program code is under the Apache License 2.0. The Sagai artwork is all rights reserved, and you may print and share the calendars you make with the artwork unchanged.</p>
    <p><b>No warranty.</b> The studio is provided as is. Holiday dates are calculated, so please check them with your government before you print.</p>
    <p>Questions: info@sagai.com.au</p>
    <div class="links" style="margin:18px 0 0">${link("https://sagai.com.au", "sagai.com.au")}${link(REPO, "Code on GitHub")}${link(REPO + "/blob/main/PRIVACY.md", "Privacy")}${link("THIRD-PARTY-NOTICES.txt", "Licences of the parts inside")}</div></div>`;
  heroRings($("#abouthero"));
}
function startApp() {
  S.year = S.status.suggestedYear; S.region = S.status.region; flip(S.year);
  document.body.classList.remove("insetup"); $("#gear").hidden = false;
  rail(); render();
}

(async () => {
  flip(S.year);
  if (window.top !== window.self) { // another website must not show the studio inside its own page
    $("#stage").innerHTML = `<h2>Open the studio in its own window</h2><p class="lead"><a href="${esc(location.href)}" target="_blank" rel="noopener noreferrer">Open Sagai Calendar Studio ↗</a></p>`;
    return;
  }
  api("whenDeleted", () => location.reload());
  try { S.status = await api("status"); }
  catch (e) { $("#stage").innerHTML = `<h2>The studio can't start</h2><p class="note">${esc(e.message)}</p>`; return; }
  const goHome = (e) => { e.preventDefault(); if (!S.status.setupDone) return; if (!$("#sheet").hidden) closeSheet(); S.projectsLoaded = false; go(YEAR); };
  $("#home").onclick = goHome; $("#hometitle").onclick = goHome;
  $("#gear").onclick = () => openSheet();
  $("#sheet-x").onclick = closeSheet;
  $("#sheet").onclick = (e) => { if (e.target.id === "sheet") closeSheet(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#sheet").hidden) closeSheet(); });
  document.querySelectorAll("#sheet-tabs [data-sheet]").forEach(b => b.onclick = () => { SH.tab = b.dataset.sheet; drawSheet(); });
  S.status.setupDone ? startApp() : startSetup(async () => { S.status = await api("status"); startApp(); });
})();
