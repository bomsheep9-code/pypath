import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (name) => readFileSync(resolve(root, name), "utf8");
const layout = read("app/layout.js");
const polish = read("app/theme-product.css");
const admin = read("app/admin/page.js");
const help = read("components/AppExperience.js");
const guide = read("components/BeginnerGuide.js");
const home = read("app/page.js");
const lobby = read("app/multiplayer/page.js");

assert.match(layout, /import "\.\/theme-product\.css"/);
assert.equal((admin.match(/href: "\/admin\//g) || []).length, 2, "Admin overview must have exactly two links");
for (const section of ["Chapters · Lessons · Quiz", "Coding Missions"]) assert(admin.includes(section));
assert.match(polish, /\.homeLoadState/);
assert.match(polish, /\.routeFeedback/);
assert.match(polish, /\.adminHome \.adminControlGrid/);
assert.match(polish, /\.helpOverlay \.helpModal/);
assert.match(polish, /@media \(max-width: 760px\)/);
assert.match(help, /role="dialog"/);
assert.match(help, /aria-modal="true"/);
assert.match(help, /aria-haspopup="dialog"/);
assert.match(help, /document\.body\.style\.overflow = "hidden"/);
assert.match(guide, /onClick=\{onNavigate\}/);
assert.match(home, /role=\{failed \? "alert" : "status"\}/);
assert.match(lobby, /aria-pressed=/);
for (const name of ["app/loading.js", "app/not-found.js", "app/error.js"]) {
  assert.match(read(name), /export default function/);
}
console.log("UI finish checks passed: help navigation, accessible selection, home states, error pages, two admin cards and responsive styles.");
