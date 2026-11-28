import fs from "node:fs";
const required = [
  "app/admin/page.js",
  "app/admin/content/page.js",
  "app/admin/questions/page.js",
  "app/admin/settings/page.js",
  "app/admin/users/page.js",
  "app/admin/maintenance/page.js",
  "app/api/admin/missions/route.js",
  "lib/server/unified-missions.js",
  "public/bg/code-dark-all-pages.png",
];
const missing = required.filter((file) => !fs.existsSync(file));
if (missing.length) {
  console.error("Missing files:\n" + missing.join("\n"));
  process.exit(1);
}
console.log("Project structure OK");
