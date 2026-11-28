import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { debugTargetsForMission, evaluateFixedDebugGoal, verifyDebugSampleRuns } from "../lib/debug-test-utils.js";
import { verifiedDebugMissionCases } from "../lib/verified-debug-mission-cases.js";

for (const [id, mission] of Object.entries(verifiedDebugMissionCases)) {
  const targets = debugTargetsForMission({ id, ...mission, sampleTests: mission.tests });
  assert.ok(targets.length > 0, `fixed goal missing: ${id}`);
  const expected = targets[0].expected;
  assert.equal(evaluateFixedDebugGoal({ stdout: `${expected}\n` }, targets).status, "pass", id);
  assert.equal(evaluateFixedDebugGoal({ stdout: `NOT ${expected}\n` }, targets).status, "fail", id);
}

// ผู้เรียนกรอก Input ใหม่ แต่ Output เป้าหมายต้องไม่เปลี่ยนตาม Input นั้น
const averageMission = verifiedDebugMissionCases["debug-ch2-average"];
const averageGoals = debugTargetsForMission({
  id: "debug-ch2-average", ...averageMission, sampleTests: averageMission.tests,
});
assert.equal(averageGoals[0].expected, "7.0");
assert.equal(evaluateFixedDebugGoal({ stdout: "2.0\n" }, averageGoals).status, "fail");
assert.equal(evaluateFixedDebugGoal({ stdout: "7.0\n" }, averageGoals).status, "pass");
assert.equal(evaluateFixedDebugGoal({ stdout: "7.0\n", error: "RuntimeError" }, averageGoals).status, "error");
assert.equal(evaluateFixedDebugGoal({ stdout: "" }, []).status, "missing");

// แม้ลองรันตรงเป้าหมาย ก็ไม่ได้ยืนยันว่าระบบให้ EXP: ปุ่มตรวจคะแนนต้องทดสอบกรณีโจทย์
const sampleResult = await verifyDebugSampleRuns(averageGoals, "source", async (_code, input) => {
  assert.equal(input, averageGoals[0].input);
  return { stdout: "7.0\n" };
});
assert.equal(sampleResult.status, "pass");
const component = readFileSync(new URL("../components/MissionLab.js", import.meta.url), "utf8");
const panel = readFileSync(new URL("../components/DebugTestRunner.js", import.meta.url), "utf8");
assert.match(component, /evaluateFixedDebugGoal\(preview, debugGoals\)/);
assert.match(component, /runPreview\(stdin\)/);
assert.match(component, /verifyDebugSampleRuns\(debugGoals, code, runCode\)/);
assert.doesNotMatch(component, /debugExpectedForInput|matchingDebugGoal/);
assert.match(component, /Output เป้าหมายของโจทย์ \(คงที่\)/);
assert.match(panel, /primaryGoal\.expected/);
assert.doesNotMatch(panel, /Input ตัวอย่างสำหรับตรวจคะแนน/);
console.log("Fixed per-mission Output comparison passed for all Debug Missions");
