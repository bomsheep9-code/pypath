// แปล error code ของ Firebase Authentication เป็นข้อความภาษาไทยที่อ่านเข้าใจง่าย
// ใช้แทนการโชว์ error.message ดิบจาก Firebase (ซึ่งเป็นภาษาอังกฤษ) ในหน้า login/register

const AUTH_ERROR_MESSAGES = {
  "auth/invalid-credential": "อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
  "auth/invalid-email": "รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง",
  "auth/user-not-found": "ไม่พบบัญชีผู้ใช้นี้ในระบบ กรุณาตรวจสอบอีเมลหรือสมัครสมาชิกก่อน",
  "auth/wrong-password": "รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
  "auth/user-disabled": "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ",
  "auth/too-many-requests": "พยายามเข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่",
  "auth/email-already-in-use": "อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบ หรือใช้อีเมลอื่นสมัคร",
  "auth/weak-password": "รหัสผ่านสั้นเกินไป กรุณาตั้งรหัสผ่านอย่างน้อย 6 ตัวอักษร",
  "auth/missing-password": "กรุณากรอกรหัสผ่าน",
  "auth/missing-email": "กรุณากรอกอีเมล",
  "auth/network-request-failed": "เชื่อมต่ออินเทอร์เน็ตไม่ได้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่",
  "auth/operation-not-allowed": "ระบบยังไม่เปิดให้เข้าสู่ระบบด้วยวิธีนี้ กรุณาติดต่อผู้ดูแลระบบ",
  "auth/requires-recent-login": "ต้องเข้าสู่ระบบใหม่อีกครั้งก่อนทำรายการนี้",
  "auth/popup-closed-by-user": "ปิดหน้าต่างก่อนดำเนินการเสร็จ กรุณาลองใหม่อีกครั้ง",
  "auth/internal-error": "ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง",
};

// ดึงรหัส error ของ Firebase ออกมา เผื่อบางกรณี error.code ไม่ถูกส่งมาตรงๆ
// แต่ยังอยู่ในรูปแบบข้อความ เช่น "Firebase: Error (auth/invalid-credential)."
function extractErrorCode(error) {
  if (error?.code) return error.code;
  const match = /\(([^)]+)\)/.exec(error?.message || "");
  return match ? match[1] : "";
}

export function translateAuthError(error, fallback = "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง") {
  const code = extractErrorCode(error);
  return AUTH_ERROR_MESSAGES[code] || fallback;
}
