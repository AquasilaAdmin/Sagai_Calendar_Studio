// First start: a short welcome, then the few questions that shape the calendar.
import { $, SAGAI, esc, api, rings, heroRings, toast } from "./ui.js";

const SETUP = [
  { t: "Welcome", s: "What the studio does", c: SAGAI.strategy },
  { t: "Your calendar", s: "Name, state and author", c: SAGAI.architecture },
  { t: "Paper", s: "Size and binding", c: SAGAI.governance },
  { t: "Ready", s: "Start your calendar", c: SAGAI.ai },
];
const Q = { step: 0, a: null, st: null, done: null };

export async function startSetup(done) {
  Q.done = done;
  document.body.classList.add("insetup");
  $("#stage").innerHTML = rings();
  try { Q.st = await api("settingsGet"); } catch (e) { $("#stage").innerHTML = `<p class="note">${esc(e.message)}</p>`; return; }
  const s = Q.st.settings;
  Q.a = { calendarName: s.calendarName, author: s.author, region: s.region, print: { ...s.print } };
  setupGo(0);
}
function setupGo(i) {
  Q.step = i;
  $("#rail").innerHTML = SETUP.map((st, k) => `<div class="step ${k === i ? "active" : k < i ? "done" : ""}" data-k="${k}" style="--c:${st.c}"><span class="dot">${k < i ? "✓" : k + 1}</span><div>${st.t}<small>${st.s}</small></div></div>`).join("");
  $("#rail").querySelectorAll(".step.done").forEach(el => el.onclick = () => setupGo(+el.dataset.k));
  [setupWelcome, setupCalendar, setupPaper, setupReady][i]($("#stage"));
  scrollTo({ top: 0 });
}
const setupShell = (title, lead, body, actions) => `<div style="--c:${SETUP[Q.step].c}"><span class="kicker">Setup, step ${Q.step + 1} of ${SETUP.length}</span><h2>${title}</h2><p class="lead">${lead}</p>${body}<div class="actions">${actions}</div></div>`;

function setupWelcome(el) {
  el.innerHTML = setupShell("Welcome to Sagai Calendar Studio", "Turn your photos into a printed calendar, one step at a time. It takes about a minute to set up.",
    `<div class="welcome"><div class="hero" id="hero"></div><div>
      <div class="line"><span class="ic">1</span><div><b>The studio works out the dates</b><span>Public holidays for every Australian state and territory, or a general calendar for anywhere else.</span></div></div>
      <div class="line"><span class="ic">2</span><div><b>You check and approve them</b><span>Add birthdays and family dates too.</span></div></div>
      <div class="line"><span class="ic">3</span><div><b>Add your photos and print</b><span>Print from your browser, or download a PowerPoint file that you can still change.</span></div></div>
      <p class="note blue" style="margin-top:14px">Your photos stay on this device. There is nothing to install, no account and no AI in the studio.</p></div></div>`,
    `<span></span><button class="btn gold" id="next">Start →</button>`);
  heroRings($("#hero"));
  $("#next").onclick = () => setupGo(1);
}
function setupCalendar(el) {
  const a = Q.a;
  el.innerHTML = setupShell("Your calendar", "You can change all of this later in Settings.",
    `<form class="form narrow" id="f">
      <label><span>Name on the cover</span><input name="calendarName" maxlength="60" value="${esc(a.calendarName)}" placeholder="For example The Merriday Family"><small>Leave it empty and the cover says "Calendar".</small></label>
      <label><span>Your state or territory</span><select name="region">${Object.entries(Q.st.regions).map(([k, v]) => `<option value="${k}" ${k === a.region ? "selected" : ""}>${esc(v)}</option>`).join("")}</select><small>Outside Australia? Leave this, and pick the General calendar when you start.</small></label>
      <label><span>Author in the file details</span><input name="author" maxlength="80" value="${esc(a.author)}" required><small>Shown in the properties of your calendar file. Change it to your own name if you like.</small></label>
    </form>`,
    `<button class="btn ghost" id="back">← Back</button><button class="btn gold" id="next">Next →</button>`);
  const keep = () => { const f = $("#f"); Object.assign(a, { calendarName: f.calendarName.value.trim(), region: f.region.value, author: f.author.value.trim() }); };
  $("#f").onsubmit = (e) => { e.preventDefault(); $("#next").click(); };
  $("#back").onclick = () => { keep(); setupGo(0); };
  $("#next").onclick = () => { keep(); if (!a.author) return toast("Please give an author name", true); setupGo(2); };
}
function setupPaper(el) {
  const p = Q.a.print;
  el.innerHTML = setupShell("Paper and binding", "A4 suits most home printers. You can change this before each build.",
    `<form class="form narrow" id="f">
      <label><span>Paper</span><select name="paper">${Q.st.papers.map(x => `<option ${p.paper === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      <label><span>Binding</span><select name="binding"><option value="top" ${p.binding === "top" ? "selected" : ""}>Spiral binding along the top</option><option value="none" ${p.binding === "none" ? "selected" : ""}>No binding</option></select><small>With binding, a strip at the top stays free for the holes.</small></label>
    </form>`,
    `<button class="btn ghost" id="back">← Back</button><button class="btn gold" id="next">Next →</button>`);
  const keep = () => { const f = $("#f"); Q.a.print = { paper: f.paper.value, binding: f.binding.value }; };
  $("#back").onclick = () => { keep(); setupGo(1); };
  $("#next").onclick = () => { keep(); setupGo(3); };
}
function setupReady(el) {
  const a = Q.a, row = (t, x) => `<div class="line"><span class="ic">✓</span><div><b>${t}</b><span>${esc(x)}</span></div></div>`;
  el.innerHTML = setupShell("Ready", "Here is what you chose.",
    `<div class="gcard" style="max-width:760px">${row("Name on the cover", a.calendarName || "Calendar")}${row("State or territory", Q.st.regions[a.region])}${row("Author", a.author)}
      ${row("Paper", `${a.print.paper}, ${a.print.binding === "top" ? "spiral binding along the top" : "no binding"}`)}${row("Your photos and dates", "Kept in this browser, on this device. Nothing is uploaded.")}</div>`,
    `<button class="btn ghost" id="back">← Back</button><button class="btn gold" id="next">Start my calendar →</button>`);
  $("#back").onclick = () => setupGo(2);
  $("#next").onclick = async () => {
    try { await api("settingsSave", { ...a, setupDone: true }); await Q.done(); } catch (e) { toast(e.message, true); }
  };
}
