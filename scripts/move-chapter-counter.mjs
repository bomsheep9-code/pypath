// ย้ายเลขบทล่าสุดจาก chapterMeta/counter ไปไว้ที่ questionBank/_chapterCounter
// รัน: node --env-file=.env.local scripts/move-chapter-counter.mjs
import { getFirestore } from "firebase-admin/firestore";
import { getAdminApp } from "./firebase-admin-app.mjs";

const db = getFirestore(getAdminApp());
const oldRef = db.collection("chapterMeta").doc("counter");
const newRef = db.collection("questionBank").doc("_chapterCounter");

const [oldSnap, newSnap, chaptersSnap] = await Promise.all([
  oldRef.get(),
  newRef.get(),
  db.collection("chapters").get(),
]);

const chapterIds = chaptersSnap.docs
  .map((doc) => /^ch([1-9]\d{0,2})$/.exec(doc.id))
  .filter(Boolean)
  .map((match) => Number(match[1]));

const oldValue = Number(oldSnap.data()?.lastChapterId || 0);
const newValue = Number(newSnap.data()?.lastChapterId || 0);
const lastChapterId = Math.max(oldValue, newValue, ...chapterIds, 0);

console.log(`chapterMeta/counter            : ${oldSnap.exists ? oldValue : "(ไม่มี)"}`);
console.log(`questionBank/_chapterCounter   : ${newSnap.exists ? newValue : "(ไม่มี)"}`);
console.log(`บทที่มีอยู่ใน chapters          : ${chapterIds.sort((a, b) => a - b).join(", ") || "-"}`);

await newRef.set({ lastChapterId }, { merge: true });
const check = await newRef.get();
if (Number(check.data()?.lastChapterId) !== lastChapterId) {
  console.error("เขียน questionBank/_chapterCounter ไม่สำเร็จ ยังไม่ลบของเดิม");
  process.exit(1);
}
console.log(`✓ เขียน questionBank/_chapterCounter = ${lastChapterId}`);

if (oldSnap.exists) {
  await oldRef.delete();
  console.log("✓ ลบ chapterMeta/counter แล้ว (collection chapterMeta จะหายไปเองเมื่อไม่มีเอกสาร)");
} else {
  console.log("chapterMeta/counter ไม่มีอยู่แล้ว ไม่ต้องลบ");
}
