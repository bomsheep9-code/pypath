import { getAuth } from "firebase-admin/auth";
import { getAdminApp } from "./firebase-admin-app.mjs";

const args = process.argv.slice(2);
const remove = args.includes("--remove");
const email = args.find((arg) => arg !== "--remove");
if (!email) {
  console.error("Usage: npm run admin:set -- email@example.com");
  process.exit(1);
}
const auth = getAuth(getAdminApp());
const user = await auth.getUserByEmail(email);
await auth.setCustomUserClaims(user.uid, { ...(user.customClaims || {}), admin: !remove });
console.log(remove ? `Removed admin: ${email}` : `Admin enabled: ${email}`);
