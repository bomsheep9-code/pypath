import { writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAdminApp } from "./firebase-admin-app.mjs";
import { debugTargetsForMission, fixedDebugTests } from "../lib/debug-test-utils.js";
import { buildDebugMissionRepairPlan } from "../lib/debug-mission-repair.js";

// Inspect first. Only --apply changes Firestore documents.
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const help = args.includes("--help") || args.includes("-h");
if (help) {
  console.log("Usage: node --env-file=.env.local scripts/fix-debug-missions.mjs [--apply]");
  console.log("Without --apply: read-only report. With --apply: back up and update missing verified targets.");
  process.exit(0);
}
if (args.some((arg) => arg !== "--apply")) {
  console.error("Unknown option. Run with --help for instructions.");
  process.exit(2);
}

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const expectedProject = process.env.FIREBASE_ADMIN_PROJECT_ID;
if (!projectId || !expectedProject || expectedProject !== projectId) {
  console.error("FIREBASE_ADMIN_PROJECT_ID must be set before reading or writing mission data.");
  process.exit(2);
}

function serializeMission(mission) {
  return JSON.parse(JSON.stringify(mission, (_key, value) => {
    if (value?.toDate && typeof value.toDate === "function") return { __timestamp: value.toDate().toISOString() };
    return value;
  }));
}

async function main() {
  const db = getFirestore(getAdminApp());
  const snapshot = await db.collection("missions").where("kind", "==", "debug").get();
  const found = [];
  const unresolved = [];
  const alreadySet = [];

  for (const doc of snapshot.docs) {
    const mission = doc.data();
    const plan = buildDebugMissionRepairPlan({ ...mission, id: doc.id });
    if (plan.status === "already") {
      alreadySet.push({ id: doc.id, title: mission.title, count: fixedDebugTests(mission.sampleTests).length });
      continue;
    }
    if (plan.status === "unresolved") {
      unresolved.push({ id: doc.id, title: mission.title || "", chapterId: mission.chapterId ?? null, prompt: mission.prompt || "" });
      continue;
    }
    const patch = plan.patch;
    found.push({ id: doc.id, title: mission.title || "", chapterId: mission.chapterId, before: serializeMission(mission), patch });
  }

  console.log(`Firebase project: ${projectId}`);
  console.log(`Debug missions: ${snapshot.size}`);
  console.log(`Already have targets: ${alreadySet.length}`);
  console.log(`Can safely update: ${found.length}`);
  console.log(`Cannot infer target without more question data: ${unresolved.length}`);
  if (found.length) console.table(found.map((row) => ({ id: row.id, title: row.title, chapter: row.chapterId, target: row.patch.sampleTests.map((t) => `${t.input || "∅"} -> ${t.expected}`).join("; "), starterCodeFixed: Boolean(row.patch.starterCode) })));
  if (unresolved.length) console.table(unresolved.map(({ id, title, chapterId }) => ({ id, title, chapter: chapterId })));

  const outputFolder = resolve("debug-mission-audit");
  await mkdir(outputFolder, { recursive: true });
  const filename = resolve(outputFolder, `report-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await writeFile(filename, JSON.stringify({ projectId, generatedAt: new Date().toISOString(), mode: apply ? "apply" : "dry-run", ready: found, alreadySet, unresolved }, null, 2), "utf8");
  console.log(`Backup/report written: ${filename}`);

  if (!apply) {
    console.log("DRY RUN only. To update safe matches in Firestore, run the same command with --apply.");
    return;
  }

  // No changes to user scores, attempts, or lesson progress; only known mission fields.
  for (const row of found) {
    const ref = db.collection("missions").doc(row.id);
    // Avoid overwriting a document that was changed between read and write.
    await db.runTransaction(async (tx) => {
      const currentSnap = await tx.get(ref);
      if (!currentSnap.exists) throw new Error(`Missing mission: ${row.id}`);
      if (fixedDebugTests(currentSnap.data()?.sampleTests).length) return;
      const currentPlan = buildDebugMissionRepairPlan({ ...currentSnap.data(), id: row.id });
      const safeTargets = currentPlan.patch?.sampleTests || [];
      if (JSON.stringify(safeTargets) !== JSON.stringify(row.patch.sampleTests)) {
        throw new Error(`Mission changed while running; retry dry run: ${row.id}`);
      }
      tx.update(ref, { ...currentPlan.patch, updatedAt: FieldValue.serverTimestamp(), debugTargetMigration: "verified-legacy-v1" });
    });
    console.log(`Updated ${row.id}`);
  }
  console.log("Firestore update complete. Restart npm run dev to clear server-side cached missions.");
  if (unresolved.length) console.log("Unresolved missions were NOT changed. Inspect their IDs in the report and supply verified expected output separately.");
}

main().catch((error) => {
  console.error("Mission repair failed:", error?.message || String(error));
  process.exitCode = 1;
});
