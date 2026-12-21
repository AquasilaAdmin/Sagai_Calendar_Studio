// Uses the finished website as a person would: from the first screen to a downloaded and a printed calendar.
// node tests/browser.js chromium|firefox|webkit   (it needs Playwright, see .github/workflows/build.yml)
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import "./setup.js";
import { checkDeck } from "../site/js/build.js";

const engine = process.argv[2] || "chromium", PORT = 4873, HOME = `http://localhost:${PORT}/`, root = path.resolve(import.meta.dirname, "..");
const playwright = createRequire(import.meta.url)("playwright");
const server = spawn(process.execPath, ["scripts/serve.js"], { cwd: root, env: { ...process.env, PORT }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise(ok => server.stdout.once("data", ok));
const browser = await playwright[engine].launch();
let view;
try {
  const context = await browser.newContext({ acceptDownloads: true }), page = view = await context.newPage(), problems = [], outside = [];
  page.setDefaultTimeout(20000);
  page.on("pageerror", e => problems.push(e.message));
  page.on("console", m => { if (m.type() === "error") problems.push(m.text()); });
  page.on("request", r => { if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(HOME)) outside.push(r.url()); });
  const next = async () => { await page.waitForSelector("#next:not([disabled])"); await page.click("#next"); };
  const choose = async (click, files) => { const [c] = await Promise.all([page.waitForEvent("filechooser"), page.click(click)]); await c.setFiles(files); };
  const save = async (click) => { const [d] = await Promise.all([page.waitForEvent("download"), click()]); return new Uint8Array(fs.readFileSync(await d.path())); };

  await page.goto(HOME);
  await next(); await page.fill("[name=calendarName]", "Browser test"); await next(); await next(); await next();
  await page.waitForSelector("#year"); await page.fill("#year", "2027"); await next();
  await page.waitForSelector("#gbox .line"); await next();
  await page.click("#add"); await page.fill("tr:last-child [data-f=full]", "Test birthday"); await page.fill("tr:last-child [data-f=date]", "2027-06-19");
  await page.check("#ok"); await page.click("#approve"); await next();

  const picture = (n) => path.join(root, "docs/images", n + ".jpg");
  await choose('[data-add="0"]', [{ name: "two  spaces.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync(picture("calendar")) }]);
  await page.waitForFunction(() => document.querySelectorAll(".pmonth .frame img[src^=blob]").length === 1);
  await page.selectOption('[data-m="0"][data-k="0"][data-f=file]', ""); await page.selectOption('[data-m="0"][data-k="0"][data-f=file]', "two  spaces.jpg");
  await choose('[data-add="0"]', picture("home"));
  await page.waitForFunction(() => document.querySelectorAll(".pmonth .frame img[src^=blob]").length === 2);
  await choose('.frame[data-drop-m="11"][data-drop-k="0"]', picture("pictures"));
  await page.waitForFunction(() => document.querySelectorAll(".pmonth .frame img[src^=blob]").length === 3);
  if (await page.$("#dupkeepall")) await page.click("#dupkeepall");
  await choose('[data-add="-1"]', { name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
  await page.waitForFunction(() => document.querySelector("#toast").textContent.includes("notes.jpg (not a picture"));
  await page.click("#psave"); await next();

  await page.click("#go:not([disabled])"); await page.waitForSelector(".rcard");
  assert.equal(await page.locator(".checks .bad").count(), 0, "a check failed after the build");
  const file = await save(() => page.click("#save")), check = await checkDeck(file, [{ full: "Test birthday" }, { full: "Christmas Day" }]);
  assert.ok(check.ok, JSON.stringify(check)); assert.equal(check.photos, 3);
  await next();
  await page.waitForFunction(() => document.querySelectorAll("#gallery .page").length === 15);
  await page.evaluate(() => { window.print = () => { window.printed = document.querySelectorAll("#printout .page").length; }; });
  await page.click("#print"); await page.waitForFunction(() => window.printed === 15);

  await page.reload(); await page.waitForSelector(".pcard"); // everything is still there
  assert.match(await page.innerText(".pcard"), /3 photos added, 3 of 36 frames chosen/);

  const second = await context.newPage(), frame = await context.newPage(); // the same browser, in two more tabs
  await second.goto(HOME); await second.waitForSelector(".pcard");
  await frame.goto(HOME + "LICENSE.txt"); await frame.evaluate((src) => { document.body.append(Object.assign(document.createElement("iframe"), { src })); }, HOME);
  await frame.frameLocator("iframe").getByText("Open the studio in its own window").waitFor(); // nobody can show it inside another page

  await page.click('.pcard [data-res$=",3"]'); // a photo deleted for good leaves no copy in the finished calendar
  await page.click('.pmonth [data-del*="spaces"]'); await page.click('[data-c="1"]');
  await page.click('[data-tab="removed"]'); await page.click("[data-purge]"); await page.click('[data-c="1"]');
  await page.waitForFunction(() => /Build the calendar again/.test(document.querySelector("#toast").textContent));
  await page.click("#home"); await page.waitForSelector(".pcard >> text=not built yet");

  await page.click("#gear"); await page.click("#wipe"); await page.click('[data-c="1"]');
  await page.waitForFunction(() => /Welcome to Sagai/.test(document.querySelector(".stage h2")?.textContent)); // and now it is gone
  await second.waitForFunction(() => /Welcome to Sagai/.test(document.querySelector(".stage h2")?.textContent)); // in the other tab too
  const late = await second.evaluate(async () => { const s = await import("/js/store.js"); await s.deleteEverything(); return s.set("late", 1).then(() => "saved", e => e.message); });
  assert.match(late, /Everything was deleted/, "work that ends late must not come back");
  assert.deepEqual(problems, []); assert.deepEqual(outside, [], "the page asked another address for something");
  console.log(`${engine} ${browser.version()}: passed`);
} catch (e) {
  console.log(`${engine}: stopped at "${await view.innerText(".stage h2").catch(() => "")}", last message "${await view.textContent("#toast").catch(() => "")}"`);
  throw e;
} finally { await browser.close(); server.kill(); }
