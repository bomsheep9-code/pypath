import assert from "node:assert/strict";
import { buildDebugMissionRepairPlan } from "../lib/debug-mission-repair.js";

const broken = { title: "Wrong Variable", prompt: "แก้ให้ใช้ตัวแปร n", starterCode: "def add_one(n):\n    return x + 1\nvalue = int(input())\nprint(add_one(value))" };
const plan = buildDebugMissionRepairPlan(broken);
assert.equal(plan.status, "ready");
assert.deepEqual(plan.patch.sampleTests, [{ input: "5", expected: "6" }]);
assert.match(plan.patch.prompt, /Input 5 → Output 6/);
assert.equal(buildDebugMissionRepairPlan({ ...broken, sampleTests: [{ input: "3", expected: "4" }] }).status, "already");
assert.equal(buildDebugMissionRepairPlan({ title: "Unspecified", prompt: "แก้โค้ด", starterCode: "print(x)" }).status, "unresolved");
assert.equal(buildDebugMissionRepairPlan({ title: "Missing Parenthesis", starterCode: 'print("Hi"' }).patch.sampleTests[0].expected, "Hi");
const alreadyCorrectDouble = buildDebugMissionRepairPlan({
  kind: "debug", title: "Double Function", prompt: "แก้ฟังก์ชันให้คูณสอง",
  starterCode: "def double(n):\n    return n * 2\n\nx = int(input())\nprint(double(x))",
});
assert.equal(alreadyCorrectDouble.status, "ready");
assert.deepEqual(alreadyCorrectDouble.patch.sampleTests, [{ input: "10", expected: "20" }]);
assert.match(alreadyCorrectDouble.patch.starterCode, /return n \+ 2/);
assert.deepEqual(buildDebugMissionRepairPlan({
  title: "Unrelated", prompt: "แก้ bug", starterCode: "def double(n):\n return n*n",
}).status, "unresolved");
console.log("Firestore Debug mission repair plan tests passed");
