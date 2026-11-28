import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readCachedProfile, writeCachedProfile } from "../lib/client-profile.js";
import { navigationActive, safeReturnPath } from "../lib/site-navigation.js";

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
try {
  for (const invalid of ["{broken", "null", "[]", '"text"', "42"]) {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => invalid } });
    assert.deepEqual(readCachedProfile(), {}, `Invalid cache ${invalid} must not crash a page`);
  }
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("Storage denied"); } });
  assert.deepEqual(readCachedProfile(), {});
  const profile = { username: "Learner", official: { totalExp: 895 } };
  assert.equal(writeCachedProfile(profile), profile, "Storage restrictions must not discard server progress");
  let stored;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    setItem: (_key, value) => { stored = value; }, getItem: () => stored,
  } });
  writeCachedProfile(profile);
  assert.deepEqual(readCachedProfile(), profile);
} finally {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else delete globalThis.localStorage;
}

for (const route of ["/chapter", "/lesson", "/battle", "/debug", "/code-challenge", "/final-chapter"]) {
  assert.equal(navigationActive(route, "/chapter"), true);
  assert.equal(navigationActive(route, "/"), false);
}
assert.equal(navigationActive("/multiplayer/history", "/multiplayer"), true);
assert.equal(navigationActive("/admin/users", "/admin"), false);
assert.equal(navigationActive("/admin/users", "/admin/users"), true);
for (const unsafe of ["//example.com", "/\\example.com", "https://example.com", "/\n/example.com", "/username", "/username/next", null]) assert.equal(safeReturnPath(unsafe), "/");
assert.equal(safeReturnPath("/battle?chapter=2&stage=1#answer"), "/battle?chapter=2&stage=1#answer");
assert.equal(safeReturnPath("/chapter"), "/chapter");
// Exercise the real logout handler with successful and failing Auth/storage.
const logout = readFileSync(new URL("../app/logout/page.js", import.meta.url), "utf8");
const handler = logout.slice(logout.indexOf("  async function confirmLogout()"), logout.indexOf("\n  return ("));
async function tryLogout({ authFails = false, storageFails = false } = {}) {
  const busy = [], messages = [], removals = [], redirects = [];
  const storage = { removeItem: (key) => { if (storageFails) throw Error("denied"); removals.push(key); } };
  const run = new Function("busy", "setBusy", "setMessage", "firebaseReady", "auth", "signOut", "localStorage", "sessionStorage", "router",
    `${handler}\nreturn confirmLogout;`)(false, (value) => busy.push(value), (value) => messages.push(value), true, {},
    async () => { if (authFails) throw Error("Auth failed"); }, storage, storage, { replace: (path) => redirects.push(path) });
  await run();
  return { busy, messages, removals, redirects };
}
const failed = await tryLogout({ authFails: true });
assert.deepEqual(failed.redirects, [], "Auth failure must not pretend logout succeeded");
assert.deepEqual(failed.removals, [], "Auth failure must retain the current user's cache");
assert.deepEqual(failed.busy, [true, false]);
assert.match(failed.messages.at(-1), /ไม่สำเร็จ/);
assert.deepEqual((await tryLogout()).redirects, ["/login"]);
assert.deepEqual((await tryLogout({ storageFails: true })).redirects, ["/login"]);
console.log("Client cache, navigation, and logout regression checks passed");
