import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement, useState } from "react";
import { renderToString } from "react-dom/server";

// Isolate the real hook from Firebase so the server and browser cache states
// can be compared deterministically without credentials or a network request.
const source = readFileSync(new URL("../lib/chapters.js", import.meta.url), "utf8")
  .replace(/^import .*;\r?\n/gm, "")
  .replace(/^export /gm, "");
const defaults = [{ id: 1, title: "Default chapter" }];
const remote = [{ id: 7, title: "Updated chapter from server" }];
let requests = 0;
const effects = [];
const chapters = new Function("useState", "useEffect", "DEFAULT_CHAPTERS", "getSecureChapters",
  `${source}\nreturn { useChapters, loadChapterList };`
)(useState, (effect) => effects.push(effect), defaults, async () => {
  requests += 1;
  return { chapters: remote };
});
function Summary() {
  const list = chapters.useChapters();
  return createElement("div", null, list.map((chapter) =>
    createElement("span", { key: chapter.id }, `${chapter.id}: ${chapter.title}`)));
}
const serverHtml = renderToString(createElement(Summary));
assert.match(serverHtml, /Default chapter/);
await chapters.loadChapterList();
const firstClientHtml = renderToString(createElement(Summary));
assert.equal(firstClientHtml, serverHtml,
  "The first render must match server HTML even when the browser chapter cache is warm");
assert.deepEqual(await chapters.loadChapterList(), remote,
  "The updated chapter list must still be available after mounting");
assert.equal(requests, 1, "Loading a cached chapter list must not repeat the request");
console.log("Chapter hydration and cache regression checks passed");
