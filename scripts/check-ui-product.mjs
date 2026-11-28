import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const admin = read("app/admin/page.js");
const siteChrome = read("components/SiteChrome.js");
const layout = read("app/layout.js");
const css = read("app/theme-product.css");
assert.match(layout, /import "\.\/theme-product\.css";/);
assert.match(admin, /title: "Chapters · Lessons · Quiz"/);
assert.match(admin, /title: "Coding Missions"/);
const sectionItems = [...admin.matchAll(/\{ href: "\/admin\/[^"\n]*", icon: "[^"\n]+", title:/g)];
assert.equal(sectionItems.length, 2, "Admin overview must keep exactly two cards");
assert.match(admin, /adminTypeIcon/);
assert.match(siteChrome, /navItemIcon/);
assert.match(css, /\.adminHome \.adminControlGrid/);
assert.match(css, /\.learningHeader/);
assert.match(css, /\.homeOverview/);
assert.match(css, /\.editorHeader/);
assert.match(css, /\.helpOverlay \.helpModal/);
for (const icon of ["home", "notebook", "user", "trophy", "users", "reference", "settings", "book", "code", "check"]) {
  assert(existsSync(resolve(root, "public", "icons", `${icon}.svg`)), `Missing nav icon ${icon}`);
}
console.log("Product UI source smoke checks passed: two admin cards, navigation icons, shared styles and help fonts");
