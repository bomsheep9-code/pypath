// แยกผลตรวจโค้ดจากผลลองรันด้วย Input ที่ผู้เรียนเลือกเอง
export function getDebugInputNotice({ codePassed, preview, comparison }) {
  if (!codePassed || !preview) return null;
  if (comparison?.status === "fail") {
    return {
      kind: "mismatch",
      title: "โค้ดถูกต้องแล้ว แต่ Input ยังไม่ตรงเป้าหมาย",
      description: "โค้ดผ่านการตรวจแล้ว แต่ Input ที่ทดลองยังทำให้ได้ Output ไม่ตรงกับเป้าหมายของโจทย์ ลองเปลี่ยน Input แล้วกดลองรันอีกครั้ง",
    };
  }
  if (comparison?.status === "error") {
    return {
      kind: "error",
      title: "โค้ดผ่านการตรวจแล้ว แต่ Input ที่ลองรันเกิดข้อผิดพลาด",
      description: "ลองตรวจรูปแบบและจำนวนค่า Input ที่กรอก แล้วกดลองรันอีกครั้ง",
    };
  }
  return null;
}
