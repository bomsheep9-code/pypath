import { getAuth } from "firebase-admin/auth";
import { getAdminApp } from "./firebase-admin-app.mjs";

const auth = getAuth(getAdminApp());
let token;
let found = 0;
do {
  const page = await auth.listUsers(1000, token);
  for (const user of page.users) {
    if (user.customClaims?.admin === true) {
      found += 1;
      console.log(`${user.email || "(no email)"}\t${user.uid}`);
    }
  }
  token = page.pageToken;
} while (token);
if (!found) console.log("No admin users found");
