"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import BeginnerGuide from "@/components/BeginnerGuide";

const HELP_SEEN_KEY = "pylearning_help_seen_v6";
const HELP_FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function AppExperience({ children }) {
  const pathname = usePathname();
  const [helpOpen, setHelpOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [helpMore, setHelpMore] = useState(false);
  const dialogRef = useRef(null);
  const focusBeforeHelp = useRef(null);
  const appPath = !["/login", "/register", "/logout"].includes(pathname);
  const welcomePath = pathname === "/" || pathname === "/chapter";

  useEffect(() => {
    try { setShowWelcome(welcomePath && localStorage.getItem(HELP_SEEN_KEY) !== "true"); }
    catch { setShowWelcome(false); }
    document.body.dataset.bgTheme = "learning";
  }, [welcomePath]);

  const openHelp = useCallback(() => {
    focusBeforeHelp.current = document.activeElement;
    setShowWelcome(false);
    setHelpMore(false);
    setHelpOpen(true);
  }, []);

  const closeHelp = useCallback((remember = false) => {
    setHelpOpen(false);
    if (remember) {
      setShowWelcome(false);
      try { localStorage.setItem(HELP_SEEN_KEY, "true"); } catch {}
    }
  }, []);

  useEffect(() => {
    const openFromPage = () => openHelp();
    window.addEventListener("pylearning:open-help", openFromPage);
    return () => window.removeEventListener("pylearning:open-help", openFromPage);
  }, [openHelp]);

  // While the guide is open, keep keyboard focus inside the dialog.
  useEffect(() => {
    if (!helpOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const handleKeydown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeHelp();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll(HELP_FOCUSABLE)]
        .filter((element) => element.getClientRects().length);
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeydown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeydown);
      if (focusBeforeHelp.current?.isConnected) focusBeforeHelp.current.focus();
    };
  }, [helpOpen, closeHelp]);

  return <>
    {children}
    {appPath && <div className="appAssist" aria-label="เครื่องมือช่วยใช้งาน">
      <button type="button" className="helpExpandMini" onClick={openHelp} aria-haspopup="dialog">? วิธีใช้</button>
    </div>}
    {showWelcome && appPath && !helpOpen && <div className="welcomeTip" role="status">
      <div><b>เริ่มเรียน Python ได้เลย</b><span>เลือกบทเรียน อ่านตัวอย่าง แล้วลองเขียนโค้ด</span></div>
      <button type="button" className="btn primary" onClick={openHelp}>ดูวิธีใช้งาน</button>
      <button type="button" className="welcomeClose" onClick={() => closeHelp(true)} aria-label="ปิดคำแนะนำ">×</button>
    </div>}
    {helpOpen && createPortal(<div className="helpOverlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeHelp(); }}>
      <section ref={dialogRef} tabIndex={-1} className="helpModal beginnerHelp" role="dialog" aria-modal="true" aria-labelledby="help-title" aria-describedby="help-description">
        <div className="helpHeader"><div><span className="eyebrow">GET STARTED</span><h2 id="help-title">วิธีใช้ PyLearning</h2><p id="help-description">เริ่มจากบทเรียน แล้วฝึกแก้โจทย์พร้อมดูผลตรวจ</p></div>
          <button type="button" className="iconClose" onClick={() => closeHelp()} aria-label="ปิดวิธีใช้งาน">×</button></div>
        <BeginnerGuide onNavigate={() => closeHelp(true)} />
        <div className="helpFooter">
          <button type="button" className="btn primary" onClick={() => closeHelp(true)}>เข้าใจแล้ว เริ่มเรียน</button>
          <button type="button" className="btn" onClick={() => setHelpMore((v) => !v)} aria-expanded={helpMore} aria-controls="help-extra">{helpMore ? "ซ่อนเคล็ดลับ" : "เคล็ดลับเพิ่มเติม"}</button>
        </div>
        {helpMore && <div className="helpMore" id="help-extra">อ่านโจทย์ → ทดลองโค้ด → ดูผลลัพธ์ → แก้ไขข้อผิดพลาด → ส่งตรวจเพื่อรับ EXP</div>}
      </section>
    </div>, document.body)}
  </>;
}
