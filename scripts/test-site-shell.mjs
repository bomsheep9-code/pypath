import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const dist = path.resolve(root, process.argv[2] || ".next");
function pageFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? pageFiles(path.join(dir, entry.name)) : entry.name === "page.js" ? [path.join(dir, entry.name)] : []);
}
const routes = pageFiles(path.join(root, "app")).map((file) => {
  const relative = path.relative(path.join(root, "app"), path.dirname(file)).replaceAll("\\", "/");
  return relative ? `/${relative}` : "/";
});
const known = new Set(routes);
let internalLinks = 0;
for (const route of routes) {
  const filename = route === "/" ? "index.html" : `${route.slice(1)}.html`;
  const html = readFileSync(path.join(dist, "server/app", filename), "utf8")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const expectedHeaders = route === "/login" || route === "/register" ? 0 : 1;
  assert.equal((html.match(/class="learningHeader"/g) || []).length, expectedHeaders, `${route} must have ${expectedHeaders} shared headers`);
  assert.match(html, /id="site-content"/, `${route} must expose a keyboard-accessible content target`);
  assert.doesNotMatch(html, /class="hud(?:\s|")/, `${route} must not retain a competing old navigation header`);
  let inAnchor = false;
  for (const match of html.matchAll(/<\/?a\b[^>]*>/g)) {
    if (match[0].startsWith("</")) { inAnchor = false; continue; }
    assert.equal(inAnchor, false, `${route} contains nested links that can break hydration`);
    inAnchor = true;
    const href = match[0].match(/\bhref="([^"]+)"/)?.[1];
    if (!href?.startsWith("/") || href.startsWith("//")) continue;
    const target = new URL(href.replaceAll("&amp;", "&"), "http://localhost").pathname;
    assert(known.has(target), `${route} links to missing page ${target}`);
    internalLinks += 1;
  }
}
console.log(`Shared header, content target, HTML links, and ${internalLinks} internal links passed across all ${routes.length} pages`);
