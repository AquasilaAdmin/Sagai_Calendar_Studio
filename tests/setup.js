// The two libraries, as the web page has them, and small helpers for the tests
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
globalThis.JSZip = require("jszip");
globalThis.PptxGenJS = require("pptxgenjs");
const site = (f) => new URL("../site/" + f, import.meta.url);
export const config = (f) => JSON.parse(fs.readFileSync(site(`config/${f}.json`), "utf8"));
export const png = (name) => "data:image/png;base64," + fs.readFileSync(site(`art/${name}.png`)).toString("base64");
