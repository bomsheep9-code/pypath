import assert from "node:assert/strict";
import { evaluateDebugTest, normalizeOutput, fixedDebugTests, debugTargetsForMission, verifyDebugSampleRuns } from "../lib/debug-test-utils.js";
assert.equal(normalizeOutput("Hello\r\n"), "Hello");
assert.deepEqual(evaluateDebugTest({ stdout: "42\n", stderr: "" }, "42").status, "pass");
assert.equal(evaluateDebugTest({ stdout: "4\n" }, "42").status, "fail");
assert.equal(evaluateDebugTest({ stdout: "hello\n" }, "").status, "preview");
assert.equal(evaluateDebugTest({ stderr: "warning" }, "ok").status, "error");
assert.equal(evaluateDebugTest({ error: "Traceback" }, "ok").status, "error");
assert.equal(evaluateDebugTest({ stdout: "\n" }, "text").status, "fail");
// Read fixed goals from mission data, with a known fallback for legacy exercises
const configured = fixedDebugTests([
  { input: "5", expected: "25" },
  { input: "3", expected: "9" },
  { input: "4", expected: "" },
  { input: "", expected: "ready" },
]);
assert.deepEqual(configured, [
  { input: "5", expected: "25" },
  { input: "3", expected: "9" },
  { input: "", expected: "ready" },
]);
assert.deepEqual(fixedDebugTests(null), []);
assert.equal(fixedDebugTests(Array.from({ length: 7 }, (_, i) => ({ expected: String(i) }))).length, 5);

// ผู้เรียนเห็นเป้าหมายและลองรันเพื่อเทียบผล
const { readFileSync } = await import("node:fs");
const runnerSource = readFileSync(new URL("../components/DebugTestRunner.js", import.meta.url), "utf8");
assert.match(runnerSource, /primaryGoal/);
assert.doesNotMatch(runnerSource, /setCases\(|onChange=|debugRemoveTest/);
assert.match(runnerSource, /ผลลัพธ์ที่ต้องได้/);
assert.match(runnerSource, /ผลลัพธ์ที่ต้องได้/);
assert.doesNotMatch(runnerSource, /กรุณาให้ผู้ดูแล/);
const missionSource = readFileSync(new URL("../components/MissionLab.js", import.meta.url), "utf8");
assert.match(missionSource, /debugTargetsForMission\(mission\)/);
assert.match(missionSource, /evaluateFixedDebugGoal\(preview, debugGoals\)/);
assert.match(missionSource, /Input สำหรับลองรันเอง/);
assert.match(missionSource, /onClick=\{\(\) => runPreview\(stdin\)\}/);
assert.doesNotMatch(missionSource, /runToTarget/);
// Output ที่แสดงให้นักเรียนเป็นค่าคงที่; ไม่เผย Input ตัวอย่าง
assert.doesNotMatch(runnerSource, /goal\.input|primaryGoal\.input/);
assert.match(runnerSource, /primaryGoal\.expected/);
assert.match(missionSource, /kind === "debug" \? \(/);
const adminRouteSource = readFileSync(new URL("../app/api/admin/missions/route.js", import.meta.url), "utf8");
assert.match(adminRouteSource, /Output เป้าหมาย/);
assert.deepEqual(debugTargetsForMission({
  title: "Wrong Variable",
  starterCode: "def add_one(n):\n    return x + 1\nvalue = int(input())\nprint(add_one(value))",
}), [{ input: "5", expected: "6" }]);
assert.deepEqual(debugTargetsForMission({
  title: "Wrong Variable", starterCode: "", sampleTests: [{ input: "8", expected: "9" }],
}), [{ input: "8", expected: "9" }]);
assert.deepEqual(debugTargetsForMission({
  title: "Any", sampleOutput: "Hello", sampleInput: "",
}), [{ input: "", expected: "Hello" }]);
assert.deepEqual(debugTargetsForMission({
  title: "Missing Parenthesis", starterCode: 'print("Welcome"',
}), [{ input: "", expected: "Welcome" }]);
assert.deepEqual(debugTargetsForMission({ title: "Unknown", starterCode: "print(x)" }), []);
assert.deepEqual(debugTargetsForMission({
  title: "Double Function",
  starterCode: "def double(n):\n    return n * 2\n\nx = int(input())\nprint(double(x))",
}), [{ input: "10", expected: "20" }]);
assert.deepEqual(debugTargetsForMission({
  title: "Double Function", starterCode: "def double(n):\n    return n * n\nx = int(input())\nprint(double(x))",
}), []);
// The manual Input is a preview only; grading must check the configured sample Input.
const goals = [{ input: "4\n5", expected: "20" }];
const multiply = async (_code, input) => {
  const [width, height] = input.split("\n").map(Number);
  return { stdout: `${width * height}\n`, stderr: "" };
};
assert.equal((await verifyDebugSampleRuns(goals, "area = width * height", multiply)).status, "pass");
const wrongOperator = await verifyDebugSampleRuns(goals, "area = width + height", async () => ({ stdout: "9\n" }));
assert.equal(wrongOperator.status, "fail");
assert.deepEqual(wrongOperator.results, [{ status: "fail", actual: "9", error: "" }]);
assert.equal(wrongOperator.index, 0);
assert.match(missionSource, /results=\{debugGradeResults\}/);
assert.match(missionSource, /Output ที่โค้ดได้ไม่ตรงกับเป้าหมาย/);
assert.equal((await verifyDebugSampleRuns(goals, "x", async () => ({error: "NameError"}))).status, "error");
assert.equal((await verifyDebugSampleRuns([], "x", multiply)).status, "missing");
assert.equal((await verifyDebugSampleRuns(goals, "x", async () => {throw new Error("timeout")})).status, "error");
assert.match(missionSource, /verifyDebugSampleRuns\(debugGoals, code, runCode\)/);
assert.match(missionSource, /placeholder="พิมพ์ Input ที่ต้องการทดลอง/);
assert.doesNotMatch(missionSource, /placeholder=\{debugGoals\[0\]/);
const secureSource = readFileSync(new URL("../lib/server/secure-game.js", import.meta.url), "utf8");
assert.match(secureSource, /testCases: \(Array\.isArray\(mission\.sampleTests\)/);
assert.match(missionSource, /Input\/Output ตัวอย่างของโจทย์/);
console.log("Debug auto-target and run-comparison tests passed");
