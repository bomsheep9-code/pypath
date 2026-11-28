import assert from "node:assert/strict";
import { verifiedDebugMissionCases, verifiedDebugCasesFor } from "../lib/verified-debug-mission-cases.js";
import { buildDebugMissionRepairPlan } from "../lib/debug-mission-repair.js";

assert.equal(Object.keys(verifiedDebugMissionCases).length, 12);
for (const [id, entry] of Object.entries(verifiedDebugMissionCases)) {
  const mission = { id, title: entry.title, chapterId: entry.chapterId, kind: "debug", prompt: "ฝึก Debug", starterCode: entry.starterCode };
  assert.deepEqual(verifiedDebugCasesFor(mission), entry.tests);
  const plan = buildDebugMissionRepairPlan(mission);
  assert.equal(plan.status, "ready", id);
  assert.deepEqual(plan.patch.sampleTests, entry.tests, id);
  assert.equal(buildDebugMissionRepairPlan({ ...mission, sampleTests: entry.tests }).status, "already", id);
  assert.equal(verifiedDebugCasesFor({ ...mission, title: "Different task" }).length, 0, id);
  assert.equal(verifiedDebugCasesFor({ ...mission, starterCode: "print(123)" }).length, 0, id);
}
assert.equal(buildDebugMissionRepairPlan({ id: "not-in-list", title: "Unknown", chapterId: 1, starterCode: "print(x)" }).status, "unresolved");
console.log("All 12 explicitly verified Debug Missions: repair plans and safety checks passed");
