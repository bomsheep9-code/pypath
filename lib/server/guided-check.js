// ตรวจการพิมพ์ตามบทฝึก ไม่ได้ประเมินโค้ดวิธีอื่นที่ให้ผลเท่ากัน
export function normalizeGuidedCode(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
    .split('\n').map(line => line.trimEnd()).join('\n').replace(/^\n+|\n+$/g, '');
}

export function checkGuidedCode(steps, answers) {
  if (!Array.isArray(answers) || !answers.length || answers.length > steps.length) return { passed: false, failedStep: 0 };
  const failedStep = answers.findIndex((answer, index) => typeof answer !== 'string' || normalizeGuidedCode(answer) !== normalizeGuidedCode(steps[index].answer));
  return { passed: failedStep === -1, failedStep };
}

const indentOf = (line) => (line.match(/^ */) || [''])[0].length;
const quote = (line) => `“${line}”`;

function firstDiffIndex(a, b) {
  const max = Math.min(a.length, b.length);
  for (let i = 0; i < max; i += 1) if (a[i] !== b[i]) return i;
  return max;
}

function explainLine(expected, actual) {
  if (expected === actual) return null;

  if (!actual.trim()) return `บรรทัดนี้ยังว่างอยู่ ให้พิมพ์ ${quote(expected)}`;

  if (expected.trim() === actual.trim()) {
    const want = indentOf(expected);
    const got = indentOf(actual);
    if (want === 0) return `บรรทัดนี้ต้องเริ่มชิดซ้าย ไม่ต้องเว้นวรรคหน้าบรรทัด ตอนนี้เว้นอยู่ ${got} ช่อง`;
    return `ตัวอักษรถูกแล้ว แต่ต้องเยื้อง ${want} ช่อง ตอนนี้เยื้อง ${got} ช่อง`;
  }

  if (expected.toLowerCase() === actual.toLowerCase()) {
    return `ตัวพิมพ์เล็ก-ใหญ่ไม่ตรง ต้องพิมพ์ ${quote(expected)}`;
  }

  if (expected.replace(/\s+/g, '') === actual.replace(/\s+/g, '')) {
    return `ตัวอักษรครบแล้ว แต่ช่องว่างไม่ตรง ต้องพิมพ์ ${quote(expected)}`;
  }

  if (expected.replace(/["']/g, '"') === actual.replace(/["']/g, '"')) {
    const mark = expected.includes('"') ? 'ฟันหนู " "' : "ฟันหนูเดี่ยว ' '";
    return `ใช้เครื่องหมายคำพูดคนละแบบ บทนี้ใช้${mark} ให้พิมพ์ ${quote(expected)}`;
  }

  const at = firstDiffIndex(expected, actual);
  const wantChar = expected[at];
  const gotChar = actual[at];
  const where = `ตำแหน่งที่ ${at + 1}`;
  if (gotChar === undefined) return `พิมพ์ไม่ครบ ขาดตั้งแต่${where} ให้พิมพ์ ${quote(expected)}`;
  if (wantChar === undefined) return `พิมพ์เกินมาตั้งแต่${where} ให้พิมพ์ ${quote(expected)}`;
  return `ผิดตั้งแต่${where} ตรงนั้นต้องเป็น "${wantChar}" แต่พิมพ์ "${gotChar}" ให้แก้ทั้งบรรทัดเป็น ${quote(expected)}`;
}

// บอกตรง ๆ ว่าต้องแก้อะไร ไม่ใช่คำใบ้
export function explainGuidedStep(expectedAnswer, studentAnswer) {
  const expected = normalizeGuidedCode(expectedAnswer).split('\n');
  const actual = normalizeGuidedCode(studentAnswer).split('\n');

  if (!normalizeGuidedCode(studentAnswer)) {
    return `ยังไม่ได้พิมพ์โค้ดของขั้นนี้ ให้พิมพ์ ${quote(expected.join(' ⏎ '))}`;
  }

  const max = Math.max(expected.length, actual.length);
  for (let i = 0; i < max; i += 1) {
    const want = expected[i];
    const got = actual[i];
    if (want === got) continue;
    const prefix = expected.length > 1 ? `บรรทัดที่ ${i + 1} ของขั้นนี้: ` : '';
    if (want === undefined) return `${prefix}บรรทัดนี้เกินมา ขั้นนี้มีแค่ ${expected.length} บรรทัด ให้ลบ ${quote(got)} ออก`;
    if (got === undefined) return `${prefix}ยังขาดอีก 1 บรรทัด ให้พิมพ์ต่อว่า ${quote(want)}`;
    return prefix + explainLine(want, got);
  }

  return `โค้ดตรงกับขั้นนี้แล้ว`;
}
