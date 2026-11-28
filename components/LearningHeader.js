import Link from "next/link";
import { getExpProgress } from "@/lib/exp-progress";
import { navigationActive } from "@/lib/site-navigation";

export default function LearningHeader({ profile = {}, pathname = "/", signedIn = false, menuOpen = false, onMenuToggle, menuId = "site-navigation" }) {
  const xp = getExpProgress(profile.official?.totalExp || 0);
  return <header className="learningHeader">
    <Link href="/" className="learningBrand">PyLearning</Link>
    {onMenuToggle && <button className="learningMenuToggle" type="button" onClick={onMenuToggle} aria-expanded={menuOpen} aria-controls={menuId}>☰ เมนู</button>}
    <nav className="learningMainNav" aria-label="เมนูหลัก">
      <Link href="/" aria-current={navigationActive(pathname, "/") ? "page" : undefined}>หน้าแรก</Link>
      <Link href="/chapter" aria-current={navigationActive(pathname, "/chapter") ? "page" : undefined}>บทเรียน Python</Link>
    </nav>
    <div className="learningAccount">
      {signedIn ? <><Link href="/profile" className="learningProfile" aria-label={`เปิดโปรไฟล์ ${profile.username || "ผู้เรียน"}`}>
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="8" r="3.5" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></svg>
        <span className="learningProfileInfo"><span>{profile.username || "ผู้เรียน"}<small>Lv.{xp.level}</small></span>
          <span className="learningAccountExp" role="progressbar" aria-label="EXP ระดับปัจจุบัน" aria-valuemin={0} aria-valuemax={xp.requiredExp} aria-valuenow={xp.exp} aria-valuetext={`${xp.exp} / ${xp.requiredExp} EXP`} title={`${xp.exp} / ${xp.requiredExp} EXP`}><span style={{width: `${xp.percent}%`}} /></span>
        </span>
      </Link>
      <Link href="/logout" className="learningLogout">ออกจากระบบ</Link></> : <Link href="/login" className="learningSignIn">เข้าสู่ระบบ</Link>}
    </div>
  </header>;
}
