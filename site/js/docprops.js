// Document properties of a calendar file: author, title, revision and the real created and modified times.
// A "file" here is the content of a .pptx: a Blob or a Uint8Array. JSZip comes from vendor/.
const APP_NAME = "Sagai Calendar Studio", DEFAULT_AUTHOR = "Sagai Frameworks";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unesc = (s) => String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

const iso = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, "Z");
// The patterns stop at the next "<", so that a strange file can't keep them busy
const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}(?:\\s[^<>]*)?>([^<]*)</${t}>`)); return m ? unesc(m[1]) : null; };
function setTag(xml, t, value, before) {
  xml = xml.replace(new RegExp(`<${t}(\\s[^<>]*)?/>`), (_, a) => `<${t}${a || ""}></${t}>`); // an empty tag
  const re = new RegExp(`(<${t}(?:\\s[^<>]*)?>)[^<]*(</${t}>)`);
  if (re.test(xml)) return xml.replace(re, (_, a, b) => a + esc(value) + b);
  const open = t === "dcterms:created" || t === "dcterms:modified" ? `<${t} xsi:type="dcterms:W3CDTF">` : `<${t}>`;
  return xml.replace(before, () => `${open}${esc(value)}</${t}>${before}`); // a function, so "$" in a name stays a "$"
}

const MAX_FILE = 500e6, MAX_UNPACKED = 800e6, MAX_PARTS = 5000, MAX_TEXT = 1e6;
async function openDeck(file) {
  if ((file.size ?? file.length) > MAX_FILE) throw new Error("The file is too large");
  const zip = await JSZip.loadAsync(file);
  if (Object.keys(zip.files).length > MAX_PARTS) throw new Error("The file has too many parts");
  return zip;
}
// Unpack one part of the file, and stop as soon as it is larger than `max` bytes. The size that a file states about
// itself is not trusted.
const unpack = (part, max) => new Promise((ok, no) => {
  const pieces = [];
  let size = 0;
  const s = part.internalStream("uint8array");
  s.on("data", (d) => { size += d.length; if (size > max) { s.pause(); pieces.length = 0; no(new Error("The file is too large when unpacked")); } else pieces.push(d); })
    .on("error", no).on("end", () => { const out = new Uint8Array(size); let at = 0; for (const d of pieces) { out.set(d, at); at += d.length; } ok(out); }).resume();
});
const partText = async (part) => new TextDecoder().decode(await unpack(part, MAX_TEXT));

// Read created time and revision from an existing file, so a rebuild keeps the first created time and counts up
async function readProps(file) {
  try {
    const zip = await openDeck(file);
    const core = await partText(zip.file("docProps/core.xml"));
    return { created: tag(core, "dcterms:created"), revision: parseInt(tag(core, "cp:revision"), 10) || 1 };
  } catch { return null; }
}

// Set the properties in an open zip (a .pptx). opts: { author, title, subject, format, previous: {created, revision} }
async function apply(zip, opts) {
  const modified = iso(Date.now()), prev = opts.previous || {};
  const created = prev.created && !isNaN(Date.parse(prev.created)) ? iso(prev.created) : modified;
  const revision = String((prev.revision || 0) + 1);
  const cf = zip.file("docProps/core.xml");
  if (cf) {
    let c = await partText(cf);
    const end = "</cp:coreProperties>";
    if (opts.title) c = setTag(c, "dc:title", opts.title, end);
    c = setTag(c, "dc:subject", opts.subject || "", end);
    c = setTag(c, "dc:creator", opts.author, end);
    c = setTag(c, "cp:lastModifiedBy", opts.author, end);
    c = setTag(c, "cp:revision", revision, end);
    c = setTag(c, "dcterms:created", created, end);
    c = setTag(c, "dcterms:modified", modified, end);
    zip.file("docProps/core.xml", c);
  }
  const af = zip.file("docProps/app.xml");
  if (af) {
    let a = await partText(af);
    const end = "</Properties>";
    a = setTag(a, "Application", APP_NAME, end);
    a = setTag(a, "AppVersion", "1.0000", end);
    a = setTag(a, "Company", opts.author, end);
    if (opts.format) a = setTag(a, "PresentationFormat", opts.format, end);
    zip.file("docProps/app.xml", a);
  }
}

// Check a file. Returns [{ok, text}]
async function check(file, author) {
  const zip = await openDeck(file);
  const core = await partText(zip.file("docProps/core.xml"));
  return [{ ok: tag(core, "dc:creator") === author && tag(core, "cp:lastModifiedBy") === author, text: `Author is ${author}` }];
}

// Set the author again in a file saved in PowerPoint and return the new file. PowerPoint writes the Office user name as
// Last modified by, and as the author of comments and of its list of changes.
const PEOPLE = /^ppt\/(?:(?:commentAuthors|authors)\.xml|changesInfos\/[^/]+\.xml)$/;
async function fix(file, author, title) {
  const zip = await openDeck(file);
  const core = await partText(zip.file("docProps/core.xml"));
  const prev = { created: tag(core, "dcterms:created"), revision: parseInt(tag(core, "cp:revision"), 10) || 1 };
  await apply(zip, { author, title: title || tag(core, "dc:title"), subject: tag(core, "dc:subject") || "", previous: prev });
  const app = zip.file("docProps/app.xml"), own = zip.file("docProps/custom.xml"), name = esc(author).replace(/"/g, "&quot;");
  if (app) { const a = await partText(app); if (tag(a, "Manager")) zip.file("docProps/app.xml", setTag(a, "Manager", "", "</Properties>")); }
  if (own) zip.file("docProps/custom.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"/>');
  for (const [n, part] of Object.entries(zip.files)) if (PEOPLE.test(n)) {
    const xml = new TextDecoder().decode(await unpack(part, 20 * MAX_TEXT)), values = { name, userId: name, initials: "", providerId: "None" };
    zip.file(n, xml.replace(/<(?:\w+:)?(?:cmAuthor|author|chgData)\s[^<>]*>/g, (t) => t.replace(/\s(name|userId|initials|providerId)="[^"]*"/g, (_, k) => ` ${k}="${values[k]}"`)));
  }
  return pack(zip);
}

// The finished file, without folder entries (they upset some cloud-sync tools)
async function pack(zip) {
  const out = new JSZip();
  let room = MAX_UNPACKED;
  for (const [n, f] of Object.entries(zip.files)) if (!f.dir) { const part = await unpack(f, room); room -= part.length; out.file(n, part, { createFolders: false }); }
  return out.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export { APP_NAME, DEFAULT_AUTHOR, openDeck, readProps, apply, check, fix, pack };
