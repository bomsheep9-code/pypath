export const learnerNavigation = [
  { href: "/", label: "หน้าแรก" },
  { href: "/review", label: "ทบทวนข้อที่ตอบผิด" },
  { href: "/profile", label: "โปรไฟล์และรางวัล" },
  { href: "/leaderboard", label: "อันดับผู้เรียน" },
  { href: "/multiplayer", label: "แข่งขันกับเพื่อน" },
];
export const adminNavigation = [
  { href: "/admin", label: "ภาพรวมผู้ดูแล" },
  { href: "/admin/content", label: "บทเรียนและคำถาม" },
  { href: "/admin/questions", label: "โจทย์เขียนโค้ด" },
  { href: "/admin/users", label: "ผู้ใช้งาน" },
  { href: "/admin/settings", label: "ตั้งค่าการเรียน" },
  { href: "/admin/maintenance", label: "สถานะระบบ" },
];
export const accountRoutes = new Set(["/login", "/register", "/username", "/logout"]);
export const courseRoutes = new Set(["/chapter", "/lesson"]);
const practiceRoutes = new Set(["/battle", "/code-challenge", "/debug", "/final-chapter"]);
export function navigationActive(pathname, href) {
  if (href === "/chapter") return courseRoutes.has(pathname) || practiceRoutes.has(pathname);
  if (href === "/") return pathname === "/";
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function safeReturnPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "/";
  try {
    const url = new URL(value, "https://pylearning.invalid");
    if (url.origin !== "https://pylearning.invalid" || url.pathname === "/username" || url.pathname.startsWith("/username/")) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return "/"; }
}
