/** Local-only Python stdout comparison; not a server grading function. */
export function normalizeOutput(output) {
  return String(output ?? "").replace(/\r\n?/g, "\n").trimEnd();
}

export function evaluateDebugTest(result, expected) {
  const error = String(result?.error || result?.stderr || "").trim();
  const actual = normalizeOutput(result?.stdout);
  if (error) return { status: "error", actual, error };
  if (String(expected ?? "").length === 0) return { status: "preview", actual, error: "" };
  return { status: actual === normalizeOutput(expected) ? "pass" : "fail", actual, error: "" };
}



// Match the known legacy classroom exercise; never infer targets from arbitrary output.
export function hasLegacyDoubleFunction(source) {
  const code = String(source ?? "").replace(/\r\n?/g, "\n").trim();
  return /^def\s+double\(n\):\s*\n\s*return\s+n\s*(?:\*\s*2|\+\s*2)\s*\n\s*x\s*=\s*int\(input\(\)\)\s*\n\s*print\(double\(x\)\)\s*$/.test(code);
}

export function fixedDebugTests(sampleTests, limit = 5) {
  if (!Array.isArray(sampleTests)) return [];
  return sampleTests.slice(0, limit)
    .filter((test) => test && test.expected != null && String(test.expected).trim() !== "")
    .map((test) => ({ input: String(test.input ?? ""), expected: String(test.expected) }));
}


// ใช้ Output ที่มากับโจทย์ก่อน ถ้ายังไม่มีจึงใช้เป้าหมายสำเร็จรูปที่ตรวจสอบได้
export function debugTargetsForMission(mission = {}) {
  const configured = fixedDebugTests(mission.sampleTests);
  if (configured.length) return configured;

  const expected = mission.targetOutput ?? mission.expectedOutput ?? mission.sampleOutput ?? mission.exampleOutput;
  if (expected != null && String(expected).trim() !== "") {
    return [{ input: String(mission.sampleInput ?? mission.exampleInput ?? ""), expected: String(expected) }];
  }

  const title = String(mission.title || "").toLowerCase().trim();
  const source = String(mission.starterCode || "");
  const prompt = String(mission.prompt || "");

  // Legacy Double Function exercise: fixed sample for doubling an integer.
  // Accept only this exact structure; other problems must provide their own targets.
  if (hasLegacyDoubleFunction(source)) {
    return [{ input: "10", expected: "20" }];
  }

  // Wrong Variable: แก้ x เป็น n ในฟังก์ชัน add_one(n)
  if (title.includes("wrong variable") && /def\s+add_one\s*\(\s*n\s*\)/.test(source)
      && /return\s+x\s*\+\s*1/.test(source)) {
    return [{ input: "5", expected: "6" }];
  }

  // เมื่อโจทย์ระบุ Output ไว้ชัดเจนในคำอธิบาย
  const stated = prompt.match(/(?:expected\s*output|target\s*output|ผลลัพธ์ที่ต้องได้|ผลลัพธ์ที่คาดหวัง)\s*[:：]\s*(?:`([^`\n]+)`|"([^"\n]+)"|'([^'\n]+)'|([^\n]+))/i);
  if (stated) {
    const goal = (stated[1] ?? stated[2] ?? stated[3] ?? stated[4] ?? "").trim();
    if (goal && goal.length <= 160 && !/[<>]/.test(goal)) {
      return [{ input: String(mission.sampleInput ?? mission.exampleInput ?? ""), expected: goal }];
    }
  }

  // โจทย์แก้วงเล็บ print ที่แสดงข้อความคงที่ สามารถรู้ Output ได้โดยไม่รันโค้ด
  if (title.includes("missing parenthesis")) {
    const printed = source.match(/\bprint\s*\(\s*(["'])([^"'\n]*)\1\s*\)?/);
    if (printed && !/\binput\s*\(/.test(source)) return [{ input: "", expected: printed[2] }];
  }

  return [];
}


// ทดลองรันเทียบ Output คงที่ของโจทย์ ไม่สร้าง Output ใหม่จาก Input ผู้เรียน
export function evaluateFixedDebugGoal(result, goals = []) {
  if (!Array.isArray(goals) || !goals.length) {
    return { status: "missing", actual: normalizeOutput(result?.stdout), error: String(result?.error || result?.stderr || "") };
  }
  return evaluateDebugTest(result, goals[0].expected);
}

// ข้อมูลลองรันที่ผู้เรียนกรอกเองไม่ใช้ตัดสินผลของกรณีตัวอย่าง
// ก่อนส่งตรวจคะแนน ให้รันด้วย Input ของโจทย์และเทียบ Output ทุกกรณี
export async function verifyDebugSampleRuns(goals, source, execute) {
  if (!Array.isArray(goals) || goals.length === 0) return { status: "missing", results: [] };
  const results = [];
  for (let index = 0; index < goals.length; index += 1) {
    const goal = goals[index];
    try {
      const result = await execute(source, goal.input);
      const comparison = evaluateDebugTest(result, goal.expected);
      results.push(comparison);
      if (comparison.status !== "pass") {
        return { status: comparison.status === "error" ? "error" : "fail", index, ...comparison, results };
      }
    } catch (error) {
      const detail = { status: "error", actual: "", error: error?.message || "ลองรันไม่สำเร็จ" };
      results.push(detail);
      return { ...detail, index, results };
    }
  }
  return { status: "pass", count: goals.length, results };
}
