import { verifiedDebugCasesFor } from "./verified-debug-mission-cases.js";
import { debugTargetsForMission, fixedDebugTests, hasLegacyDoubleFunction } from "./debug-test-utils.js";

function exampleLine(tests) {
  const test = tests[0];
  if (!test) return "";
  const input = test.input.trim();
  const output = test.expected.trim();
  if (!output || output.includes("\n") || output.length > 100 || input.length > 100) return "";
  return input ? `ตัวอย่าง: Input ${input} → Output ${output}` : `ผลลัพธ์เป้าหมาย: ${output}`;
}

export function buildDebugMissionRepairPlan(mission = {}) {
  if (fixedDebugTests(mission.sampleTests).length) return { status: "already", patch: null };
  const verifiedCases = verifiedDebugCasesFor(mission);
  const targets = verifiedCases.length ? verifiedCases : debugTargetsForMission(mission);
  if (!targets.length) return { status: "unresolved", patch: null };
  const source = String(mission.starterCode || mission.brokenCode || "");
  const isKnownDoubleFunction = hasLegacyDoubleFunction(source);
  const isKnownWrongVariable = /wrong variable/i.test(String(mission.title || ""))
    && /def\s+add_one\s*\(\s*n\s*\)/.test(source)
    && /return\s+x\s*\+\s*1/.test(source);
  const isSinglePrintWithMissingParenthesis = /missing parenthesis/i.test(String(mission.title || ""))
    && /^\s*print\s*\(\s*(["'])([^"'\n]*)\1\s*\)?\s*$/.test(source);
  const explicitTarget = ["targetOutput", "expectedOutput", "sampleOutput", "exampleOutput"]
    .some((key) => mission[key] != null && String(mission[key]).trim() !== "")
    || /(?:expected\s*output|target\s*output|ผลลัพธ์ที่ต้องได้|ผลลัพธ์ที่คาดหวัง)\s*[:：]/i.test(String(mission.prompt || ""));
  if (!verifiedCases.length && !isKnownDoubleFunction && !isKnownWrongVariable && !isSinglePrintWithMissingParenthesis && !explicitTarget) {
    return { status: "unresolved", patch: null };
  }
  // Do not construct a runnable test with missing stdin; its result cannot be verified.
  if (/\binput\s*\(/.test(source) && targets.some((test) => !test.input.trim())) {
    return { status: "unresolved", patch: null };
  }

  const patch = { sampleTests: targets };
  // If the legacy "double" starter is already correct, turn it into an actual
  // debugging exercise. Preserve the expected doubling behavior in sampleTests.
  if (isKnownDoubleFunction && /return\s+n\s*\*\s*2/.test(source)) {
    const buggy = source.replace(/return\s+n\s*\*\s*2/, "return n + 2");
    patch.starterCode = buggy;
    patch.brokenCode = buggy;
  }
  const prompt = String(mission.prompt || "").trim();
  const example = exampleLine(targets);
  if (!verifiedCases.length && example && !prompt.includes(example) && prompt.length + example.length < 1950) {
    patch.prompt = `${prompt}\n${example}`.trim();
  }
  return { status: "ready", patch };
}
