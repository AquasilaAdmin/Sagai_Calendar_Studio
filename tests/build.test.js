import test from "node:test";
import assert from "node:assert/strict";
import { config, png } from "./setup.js";
import * as H from "../site/js/holidays.js";
import * as DP from "../site/js/docprops.js";
import { buildDeck, checkDeck, ART } from "../site/js/build.js";
import { FRAMES } from "../site/js/plan.js";
const AU = config("australia"), art = Object.fromEntries(ART.map(n => [n, png(n)]));
const make = (extra) => buildDeck({ year: 2027, art, coverTitle: "", regionName: "", dates: [], docProps: { author: "Sagai Frameworks" }, ...extra });

test("a calendar for every state builds and holds every date", async () => {
  for (const [id, name] of Object.entries(AU.regions)) {
    const dates = H.build(AU, 2027, id).rows.concat({ date: "2027-06-19", full: "Tom & Ana's <big> day", short: "Tom & Ana", type: "family" });
    const check = await checkDeck(await make({ dates, regionName: name }), dates);
    assert.ok(check.ok, `${id}: ${JSON.stringify(check)}`);
  }
});
test("the file is branded, and its properties are true", async () => {
  const file = await make(), zip = await JSZip.loadAsync(file);
  const core = await zip.file("docProps/core.xml").async("string"), app = await zip.file("docProps/app.xml").async("string");
  assert.match(core, /<dc:creator>Sagai Frameworks<\/dc:creator>/);
  assert.match(app, /<Application>Sagai Calendar Studio<\/Application>/);
  const p = await DP.readProps(file);
  assert.ok(Math.abs(Date.now() - Date.parse(p.created)) < 60000);
  assert.match(await zip.file("ppt/slides/slide1.xml").async("string"), /Made with Sagai Calendar Studio/);
  assert.match(await zip.file("ppt/slides/slide15.xml").async("string"), /sagai\.com\.au/);
  for (let n = 3; n <= 14; n++) assert.match(await zip.file(`ppt/slides/slide${n}.xml`).async("string"), /descr="The Sagai rings"/);
});
test("every paper size and binding gives the right page size", async () => {
  for (const [paper, w] of [["A3", 420], ["A4", 297], ["A5", 210], ["A6", 148]]) for (const binding of ["top", "none"]) {
    const zip = await JSZip.loadAsync(await make({ print: { paper, binding } }));
    const cx = Number((await zip.file("ppt/presentation.xml").async("string")).match(/<p:sldSz cx="(\d+)"/)[1]);
    assert.ok(Math.abs(cx - w * 36000) < 36000, `${paper}: ${cx}`);
  }
});
test("photos land in their frames, at the sizes that plan.js uses", async () => {
  const pictures = Array.from({ length: 12 }, () => [png("mark"), null, png("mark")]);
  const file = await make({ pictures, photoStyle: { style: "straight", rots: [] } });
  assert.equal((await checkDeck(file, [])).photos, 24);
  const slide = await (await JSZip.loadAsync(file)).file("ppt/slides/slide3.xml").async("string");
  const pics = slide.match(/<p:pic>[\s\S]*?<\/p:pic>/g).filter(x => x.includes('type="pic"')).map(x => x.match(/<a:ext cx="(\d+)" cy="(\d+)"/).slice(1).map(Number));
  const f = 195 / 210; // the binding strip makes the page content smaller
  [FRAMES[0], FRAMES[2]].forEach((fr, i) => [fr.w, fr.h].forEach((v, j) => assert.ok(Math.abs(pics[i][j] - v * f * 914400) < 3000, `${pics[i]}`)));
});
test("the author can be set again after PowerPoint changed it", async () => {
  const zip = await JSZip.loadAsync(await make());
  zip.file("docProps/core.xml", (await zip.file("docProps/core.xml").async("string")).replace(/(<cp:lastModifiedBy>)[^<]*/, "$1Office User"));
  const changed = await zip.generateAsync({ type: "uint8array" });
  assert.equal((await DP.check(changed, "Sagai Frameworks"))[0].ok, false);
  assert.equal((await DP.check(await DP.fix(changed, "Sagai Frameworks"), "Sagai Frameworks"))[0].ok, true);
});
test("setting the author again removes the names that PowerPoint keeps elsewhere", async () => {
  const zip = await JSZip.loadAsync(await make()), core = await zip.file("docProps/core.xml").async("string");
  zip.file("docProps/core.xml", core.replace(/<dc:creator>[^<]*<\/dc:creator>/, "<dc:creator/>"));
  zip.file("docProps/app.xml", (await zip.file("docProps/app.xml").async("string")).replace("</Properties>", "<Manager>Jane Citizen</Manager></Properties>"));
  zip.file("docProps/custom.xml", "<Properties><property name=\"Owner\"><vt:lpwstr>Jane Citizen</vt:lpwstr></property></Properties>");
  zip.file("ppt/commentAuthors.xml", '<p:cmAuthorLst><p:cmAuthor id="0" name="Jane Citizen" initials="JC" lastIdx="1" clrIdx="0"/></p:cmAuthorLst>');
  zip.file("ppt/authors.xml", '<p188:authorLst><p188:author id="{1}" name="Jane Citizen" initials="JC" userId="S::jane@example.com::1" providerId="AD"/></p188:authorLst>');
  zip.file("ppt/changesInfos/changesInfo1.xml", '<pc:chgInfo><pc:chgData name="Jane Citizen" userId="1" providerId="LiveId" clId="{2}"/></pc:chgInfo>');
  const file = await DP.fix(await zip.generateAsync({ type: "uint8array" }), 'The "M" & Co'), after = await JSZip.loadAsync(file);
  assert.equal((await DP.check(file, 'The "M" & Co'))[0].ok, true);
  for (const [name, part] of Object.entries(after.files)) if (/\.xml$/.test(name)) assert.doesNotMatch(await part.async("string"), /jane|"JC"/i, name);
  assert.equal((await after.file("docProps/core.xml").async("string")).match(/<dc:creator/g).length, 1);
  assert.match(await after.file("ppt/commentAuthors.xml").async("string"), /id="0" name="The &quot;M&quot; &amp; Co" initials="" lastIdx="1"/);
});
test("a file made to jam the studio is refused quickly", async () => {
  const jam = async (name, content) => { const zip = await JSZip.loadAsync(await make()); zip.file(name, content); return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }); };
  const started = Date.now();
  await assert.rejects(DP.fix(await jam("docProps/core.xml", "<dcterms:created ".repeat(160000)), "A"), /too large/);
  await assert.rejects(DP.fix(await jam("ppt/media/a.bin", new Uint8Array(900e6)), "A"), /too large/);
  await DP.fix(await jam("docProps/core.xml", "<dc:creator ".repeat(80000)), "A"); // under the limit, and still quick
  assert.ok(Date.now() - started < 60000);
});
