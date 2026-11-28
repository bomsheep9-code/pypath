"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { refreshOfficialProgress } from "@/lib/secure-progress";
import { accountRoutes, courseRoutes, learnerNavigation, adminNavigation, navigationActive } from "@/lib/site-navigation";
import LearningHeader from "@/components/LearningHeader";

const navIcon = {
  "/": "home", "/review": "notebook", "/profile": "user",
  "/leaderboard": "trophy", "/multiplayer": "users",
  "/admin": "settings", "/admin/content": "book", "/admin/questions": "code",
  "/admin/users": "users", "/admin/settings": "settings", "/admin/maintenance": "check",
};

export default function SiteChrome({ children }) {
  const pathname = usePathname() || "/";
  const [profile, setProfile] = useState({});
  const [signedIn, setSignedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const accountPage = accountRoutes.has(pathname);
  const standaloneAuthPage = pathname === "/login" || pathname === "/register";
  const contextual = courseRoutes.has(pathname);
  const adminPage = pathname === "/admin" || pathname.startsWith("/admin/");

  useEffect(() => {
    if (!auth) { setAuthReady(true); return; }
    let active = true;
    let revision = 0;
    const stop = onAuthStateChanged(auth, (user) => {
      const currentRevision = ++revision;
      setSignedIn(Boolean(user));
      setProfile({});
      setIsAdmin(false);
      setAuthReady(false);
      if (!user) { setAuthReady(true); return; }
      const accountEntry = ["/login", "/register", "/logout"].includes(window.location.pathname);
      user.getIdTokenResult().catch(() => null).then((token) => {
        if (!active || revision !== currentRevision) return;
        setIsAdmin(token?.claims?.admin === true);
        setAuthReady(true);
      });
      if (!accountEntry) refreshOfficialProgress().catch(() => null).then((nextProfile) => {
        if (active && revision === currentRevision && nextProfile) setProfile(nextProfile);
      });
    });
    const updateProfile = (event) => {
      if (auth.currentUser && event.detail?.uid === auth.currentUser.uid) setProfile(event.detail.profile);
    };
    window.addEventListener("pylearning:profile-updated", updateProfile);
    return () => {
      active = false;
      revision += 1;
      stop();
      window.removeEventListener("pylearning:profile-updated", updateProfile);
    };
  }, []);

  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const closeWithEscape = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeWithEscape);
    return () => window.removeEventListener("keydown", closeWithEscape);
  }, [menuOpen]);
  const navigation = adminPage && isAdmin ? adminNavigation : learnerNavigation;

  return <div className={`siteChrome${contextual ? " hasCourseContents" : ""}${accountPage ? " isAccountPage" : ""}${standaloneAuthPage ? " standaloneAuthPage" : ""}`}>
    <a className="siteSkipLink" href="#site-content">ข้ามไปเนื้อหา</a>
    {!standaloneAuthPage && <LearningHeader profile={profile} pathname={pathname} signedIn={signedIn}
      menuOpen={menuOpen} onMenuToggle={!contextual && !accountPage ? () => setMenuOpen(!menuOpen) : undefined}
      menuId="site-navigation" />}
    <div className={`siteBody${menuOpen ? " menuOpen" : ""}`}>
      {!contextual && !accountPage && <aside className="siteSidebar" id="site-navigation" aria-label={adminPage && isAdmin ? "เมนูผู้ดูแล" : "เมนูการเรียน"}>
        <h2>{adminPage && isAdmin ? "จัดการระบบ" : "การเรียนของฉัน"}</h2>
        <nav onClick={() => setMenuOpen(false)}>{navigation.map((item) => <Link key={item.href} href={item.href}
          aria-current={navigationActive(pathname, item.href) ? "page" : undefined}><span className="navItemIconBox"><img className="navItemIcon" src={`/icons/${navIcon[item.href] || "book"}.svg`} alt="" aria-hidden="true" /></span><span className="navItemLabel">{item.label}</span><span className="navItemArrow" aria-hidden="true">›</span></Link>)}</nav>
        {isAdmin && !adminPage && <Link className="siteAdminLink" href="/admin">จัดการระบบ</Link>}
        {adminPage && isAdmin && <Link className="siteAdminLink" href="/">กลับหน้าผู้เรียน</Link>}
      </aside>}
      <div className="siteRouteContent" id="site-content" tabIndex={-1}>
        {adminPage && !authReady ? <section className="content"><p role="status">กำลังตรวจสิทธิ์ผู้ดูแล...</p></section>
          : adminPage && !isAdmin ? <section className="content"><h1>เฉพาะผู้ดูแลระบบ</h1><p>{signedIn ? "บัญชีนี้ไม่มีสิทธิ์จัดการระบบ" : "กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแล"}</p><Link className="btn" href={signedIn ? "/" : "/login"}>{signedIn ? "กลับหน้าหลัก" : "เข้าสู่ระบบ"}</Link></section>
          : children}
      </div>
    </div>
  </div>;
}
