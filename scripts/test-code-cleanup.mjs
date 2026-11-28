import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { isValidEmail, hasMinPasswordLength } from "../lib/auth-input.js";
import { includesChapter } from "../lib/official-defaults.js";

assert.equal(isValidEmail(" student@example.com "), true);
assert.equal(isValidEmail("wrong-address"), false);
assert.equal(isValidEmail(" a@@b.com "), false);
assert.equal(hasMinPasswordLength("12345"), false);
assert.equal(hasMinPasswordLength("123456"), true);
assert.equal(hasMinPasswordLength(" 12345 "), true);
assert.equal(includesChapter([1, "2"], "2"), true);
assert.equal(includesChapter(null, 2), false);

for (const page of ["app/login/page.js", "app/register/page.js"]) {
  const source = readFileSync(page, "utf8");
  assert.match(source, /useRedirectAuthenticated\(\)/);
  assert.match(source, /isValidEmail\(trimmedEmail\)/);
  assert.match(source, /hasMinPasswordLength\(/);
}
const layout = readFileSync("app/layout.js", "utf8");
assert.match(layout, /import "\.\/theme-product\.css"/);
assert.doesNotMatch(layout, /contrast-audit\.css/);
assert.equal(existsSync("app/contrast-audit.css"), false);
const server = readFileSync("lib/server/secure-game.js", "utf8");
assert.match(server, /import \{ createOfficialDefaults, includesChapter \} from "@\/lib\/official-defaults"/);
assert.doesNotMatch(server, /function includesChapter\(/);
assert.match(server, /normalizeQuizAnswer/);
console.log("Code cleanup checks passed (shared input rules, route hook, CSS entry, chapter helper)");
