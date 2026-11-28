import { readFile } from "node:fs/promises";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAdminApp } from "./firebase-admin-app.mjs";

const lessons = JSON.parse(await readFile(new URL("./seed-data/lessons.json", import.meta.url), "utf8"));
const expectedIds = [1, 2, 3, 4, 5, 6];
if (JSON.stringify(lessons.map((lesson) => lesson.chapterId)) !== JSON.stringify(expectedIds)) {
  throw new Error("Lesson content must contain chapters 1 through 6 in order.");
}

const app = getAdminApp();
const db = getFirestore(app);
const batch = db.batch();
for (const { chapterId, ...lesson } of lessons) {
  batch.set(db.collection("lessonBank").doc(`ch${chapterId}`), {
    chapterId,
    ...lesson,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}
await batch.commit();
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "configured project";
console.log(`Updated lessons ch1-ch6 in ${projectId}/(default)/lessonBank.`);
console.log(`Included ${lessons.reduce((count, lesson) => count + lesson.examples.length, 0)} step-by-step examples.`);
