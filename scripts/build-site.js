// Makes the website in dist/: the files in site/, the two libraries and the licences. Nothing is compiled or changed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), DIST = path.join(ROOT, "dist"), MODULES = path.join(ROOT, "node_modules");
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
if (!fs.readFileSync(path.join(ROOT, "site/js/studio.js"), "utf8").includes(`VERSION = "${version}"`)) throw new Error("The version in site/js/studio.js differs from package.json");

fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "site"), DIST, { recursive: true });
fs.mkdirSync(path.join(DIST, "vendor"));
fs.copyFileSync(path.join(MODULES, "jszip/dist/jszip.min.js"), path.join(DIST, "vendor/jszip.min.js"));
// without the last line, which points to a file that is not on the website
fs.writeFileSync(path.join(DIST, "vendor/pptxgen.min.js"), fs.readFileSync(path.join(MODULES, "pptxgenjs/dist/pptxgen.min.js"), "utf8").replace(/\n\/\/# sourceMappingURL=.*\s*$/, "\n"));

// jszip.min.js contains pako, lie, immediate, setimmediate, readable-stream and its helpers
const parts = ["pptxgenjs", "jszip", "pako", "lie", "immediate", "setimmediate", "readable-stream", "core-util-is", "inherits", "isarray", "process-nextick-args", "safe-buffer", "string_decoder", "util-deprecate"];
const notices = parts.map(name => {
  const dir = path.join(MODULES, name), j = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  const all = fs.readdirSync(dir), own = all.filter(f => /^licen[cs]e/i.test(f)), files = own.length ? own : all.filter(f => /^readme/i.test(f)), text = files.map(f => fs.readFileSync(path.join(dir, f), "utf8").trim()).join("\n\n");
  if (!text) throw new Error("No licence found for " + name);
  return `${"=".repeat(78)}\n${j.name} ${j.version} (${name === "jszip" ? "used under the MIT licence" : j.license})\n${"=".repeat(78)}\n\n${text}\n`;
});
fs.writeFileSync(path.join(DIST, "THIRD-PARTY-NOTICES.txt"), [`SAGAI CALENDAR STUDIO ${version}: PARTS MADE BY OTHERS\n\nThe studio includes the parts below. Each keeps its own licence.\n`, ...notices].join("\n"));
for (const f of ["LICENSE", "NOTICE"]) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f + ".txt"));
console.log(`Website ${version} is in dist/`);
