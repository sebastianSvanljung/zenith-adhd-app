import fs from "fs";
import path from "path";

// Opening a screen inside the More tab from elsewhere must keep the More menu underneath it.
// Without `initial: false` that screen becomes the bottom of the tab: it has no way back, and
// pressing More keeps returning to it.

const SOURCE_ROOT = path.join(__dirname, "..", "src");

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(js|ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

// Both ways the app writes such a link: navigate("More", {...}) and { name: "More", params: {...} }.
const LINK_INTO_MORE = /(?:navigate\(\s*"More",|name:\s*"More",\s*params:)\s*\{[^}]*screen:[^}]*\}/g;

describe("links into the More tab", () => {
  const links = sourceFiles(SOURCE_ROOT).flatMap(file => fs.readFileSync(file, "utf8").match(LINK_INTO_MORE) ?? []);

  it("are found, so this check is really looking at something", () => {
    expect(links.length).toBeGreaterThanOrEqual(3);
  });

  it("all keep the More menu underneath", () => {
    links.forEach(link => expect(link).toContain("initial: false"));
  });
});
