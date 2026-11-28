import assert from "node:assert/strict";
import { generatePythonSolution, gradePythonCode, parseAiGrade, requireAiConfig } from "../lib/server/ai-code-grader.js";

const wrong = parseAiGrade({
  passed: false,
  feedback: "พบจุดที่ต้องแก้ 1 จุด",
  checks: [{
    location: "บรรทัด 3",
    requirement: "ต้องเปรียบเทียบ n กับ 0",
    passed: false,
    reason: "ใช้เครื่องหมาย = แทน ==",
    fix: "เปลี่ยน = เป็น == ในเงื่อนไข if",
  }],
  suggestions: [],
});
assert.equal(wrong.passed, false);
assert.equal(wrong.checks.length, 1);
assert.equal(wrong.checks[0].location, "บรรทัด 3");
assert.equal(wrong.suggestions.length, 0);

const correct = parseAiGrade({ passed: true, feedback: "ผ่าน", checks: [], suggestions: [] });
assert.equal(correct.passed, true);
assert.deepEqual(correct.checks, []);

assert.throws(() => parseAiGrade({ passed: false, feedback: "ยังผิด", checks: [], suggestions: [] }), /ส่งผลไม่ครบ/);

process.env.GEMINI_API_KEY = "test-key";
delete process.env.GEMINI_GRADING_MODEL;
assert.throws(() => requireAiConfig(), (error) => error.code === "ai-not-configured");
process.env.GEMINI_GRADING_MODEL = "gemini-test-model";
assert.equal(requireAiConfig().model, "gemini-test-model");
assert.throws(() => parseAiGrade({
  passed: true, feedback: "ผ่าน", suggestions: [],
  checks: [{ location: "บรรทัด 1", requirement: "พิมพ์ 1", passed: false, reason: "ผิด", fix: "ลองเช็กอีกครั้ง" }],
}), /ส่งผลไม่ครบ/, "ห้ามผ่านหาก AI รายงานข้อผิดพลาด");
assert.throws(() => parseAiGrade({
  passed: false, feedback: "ไม่ผ่าน", suggestions: [], checks: [
    { location: "บรรทัด 1", requirement: "พิมพ์ 1", passed: true, reason: "ถูก", fix: "ไม่ต้องแก้" },
  ],
}), /ส่งผลไม่ครบ/, "ห้ามไม่ผ่านพร้อมรายการที่ทุกข้อถูกต้อง");
let requestBody = null;
const fakeFetch = async (_url, options) => {
  requestBody = JSON.parse(options.body);
  return {
    ok: true,
    status: 200,
    async json() {
      const isFinal = requestBody.systemInstruction.parts[0].text.includes("FINAL EXAM MODE");
      return { candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({
        passed: false,
        feedback: isFinal ? "ผิด" : "พบจุดที่ต้องแก้ 1 จุด",
        checks: isFinal ? [] : [{ location: "ส่วน if", requirement: "ตรวจเลขคู่", passed: false, reason: "เงื่อนไขกลับด้าน", fix: "ให้ตรวจเงื่อนไขของเลขคู่อีกครั้ง" }],
        suggestions: [],
      }) }] } }] };
    },
  };
};
await gradePythonCode({ title: "เลขคู่", prompt: "รับ n แล้วพิมพ์ Even เมื่อเป็นเลขคู่" }, "n = int(input())\nif n % 2 != 0:\n    print('Even')", fakeFetch);
const system = requestBody.systemInstruction.parts[0].text;
assert.match(system, /ONLY actual failed points/);
assert.match(system, /maximum 4/);
assert.match(system, /Do not provide a full solution/);
assert.match(system, /checks=\[\]/);
assert.equal(requestBody.generationConfig.maxOutputTokens, 1200);
await gradePythonCode({kind: "debug", title:"Wrong Operator", prompt:"หาพื้นที่", testCases:[{input:"4\n5", expected:"20"}]}, "print(9)", fakeFetch);
const assignmentWithCases = JSON.parse(requestBody.contents[0].parts[0].text).assignment;
assert.deepEqual(assignmentWithCases.testCases, [{input:"4\n5", expected:"20"}]);
assert.match(requestBody.systemInstruction.parts[0].text, /corresponding input/);
const examWrong = parseAiGrade({ passed: false, feedback: "ผิด", checks: [], suggestions: [] }, "final");
assert.deepEqual(examWrong, { passed: false, feedback: "ผิด", checks: [], suggestions: [] });
const examResult = await gradePythonCode({ kind: "final", title: "สอบ", prompt: "ตรวจเลขคู่" }, "print('Even')", fakeFetch);
assert.equal(examResult.feedback, "ผิด");
assert.deepEqual(examResult.checks, []);
assert.deepEqual(examResult.suggestions, []);
assert.match(requestBody.systemInstruction.parts[0].text, /FINAL EXAM MODE/);
assert.deepEqual(parseAiGrade({ passed: true, feedback: "ผ่าน", checks: [], suggestions: [] }, "final"), { passed: true, feedback: "ถูก", checks: [], suggestions: [] });
assert.throws(() => parseAiGrade({ passed: true, feedback: "ผ่าน", checks: [
  { location: "บรรทัด 1", requirement: "A", passed: false, reason: "ผิด", fix: "แก้" },
], suggestions: [] }, "final"), /ส่งผลไม่ครบ/);
let solutionRequest = null;
const mockSolution = async (_url, options) => {
  solutionRequest = JSON.parse(options.body);
  return {
    ok: true,
    status: 200,
    async json() {
      return { candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"solution":"print(42)"}' }] } }] };
    },
  };
};
const solution = await generatePythonSolution({ title: "Print", prompt: "พิมพ์ 42" }, mockSolution);
assert.equal(solution, "print(42)\n");
assert.equal(solutionRequest.generationConfig.maxOutputTokens, 2500);
assert.equal(solutionRequest.generationConfig.responseMimeType, "application/json");

const mockApiFailure = async () => ({ ok: false, status: 429, json: async () => ({ error: "rate limit" }) });
await assert.rejects(
  gradePythonCode({ title: "ทดสอบ", prompt: "พิมพ์ 42" }, "print(42)", mockApiFailure),
  (error) => error.code === "ai-unavailable" && error.status === 429,
);
console.log("AI feedback and solution format tests passed");
