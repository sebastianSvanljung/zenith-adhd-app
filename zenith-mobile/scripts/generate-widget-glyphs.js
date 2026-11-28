const fs = require("fs");
const path = require("path");
const vm = require("vm");

// The widget extension cannot draw react-native-svg, so the app's skill glyphs and the
// icon's T are written into its asset catalog from the same source the app reads.
// Run this, then `npm run sync-widget`. A test fails if the two ever drift apart.

const ROOT = path.join(__dirname, "..");
const CATALOG = path.join(ROOT, "Widget-Extension", "Assets.xcassets");
// The widget only draws glyphs at 16 points or larger, so these are Glyph.js's regular values.
const STROKE_WIDTH = 1.75;
const SOFT_FILL = 0.22;

function read(...parts) {
  return fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
}

// The app's constants are ES modules, which plain Node cannot require.
function readConstant(file, name) {
  const source = read(...file);
  const start = source.indexOf(`export const ${name} =`);
  const end = source.indexOf("\n}", start) >= 0 && source[source.indexOf("=", start) + 2] === "{"
    ? source.indexOf("\n};", start) + 3
    : source.indexOf("];", start) + 2;
  if (start < 0 || end < start) throw new Error(`${name} not found in ${file.join("/")}`);
  const statement = source.slice(start, end).replace(`export const ${name} =`, "result =");
  const sandbox = { result: null };
  vm.runInNewContext(statement, sandbox);
  return sandbox.result;
}

function markPath() {
  const match = read("src", "components", "LaunchMark.js").match(/const T_PATH = "([^"]+)"/);
  if (!match) throw new Error("T_PATH not found in LaunchMark.js");
  return match[1];
}

function shapeElement(shape) {
  const isFilled = Boolean(shape.f || shape.fo || shape.s);
  const stroke = shape.fo || shape.s
    ? `stroke="none"`
    : `stroke="#000000" stroke-width="${shape.w ?? STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"`;
  const fill = isFilled ? `fill="#000000" fill-opacity="${shape.s ? 1 : SOFT_FILL}"` : `fill="none"`;
  const opacity = shape.o === undefined ? "" : ` opacity="${shape.o}"`;
  const attributes = `${stroke} ${fill}${opacity}`;

  return shape.c
    ? `<circle cx="${shape.c[0]}" cy="${shape.c[1]}" r="${shape.c[2]}" ${attributes}/>`
    : `<path d="${shape.p}" ${attributes}/>`;
}

function svg(width, height, viewBox, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">\n${body}\n</svg>\n`;
}

function imageSet(name) {
  return `${JSON.stringify({
    images: [{ filename: `${name}.svg`, idiom: "universal" }],
    info: { author: "xcode", version: 1 },
    properties: { "preserves-vector-representation": true, "template-rendering-intent": "template" },
  }, null, 2)}\n`;
}

function assetName(skillName) {
  return `glyph-${skillName.toLowerCase().replace(/ /g, "-")}`;
}

/** Every file the catalog should hold, as { "name.imageset/file": contents }. */
function buildAssets() {
  const glyphs = readConstant(["src", "constants", "glyphs.js"], "GLYPHS");
  const skills = readConstant(["src", "constants", "skills.js"], "SKILLS");
  const files = {};
  const add = (name, contents) => {
    files[`${name}.imageset/${name}.svg`] = contents;
    files[`${name}.imageset/Contents.json`] = imageSet(name);
  };

  for (const skill of skills) {
    if (!glyphs[skill]) throw new Error(`no glyph for ${skill}`);
    add(assetName(skill), svg(24, 24, "0 0 24 24", glyphs[skill].map(shapeElement).join("\n")));
  }
  // A small natural size: the widget scales the vector up, and an oversized one is refused.
  add("mark-t", svg(56, 50, "0 0 560 500", `<path d="${markPath()}" fill="#000000"/>`));
  return files;
}

function writeAssets() {
  const files = buildAssets();
  for (const [relativePath, contents] of Object.entries(files)) {
    const target = path.join(CATALOG, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
  console.log(`[widget-glyphs] wrote ${Object.keys(files).length} files`);
}

if (require.main === module) writeAssets();

module.exports = { buildAssets, assetName };
