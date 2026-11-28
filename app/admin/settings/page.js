"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminRequest } from "@/lib/admin-client";
import ButtonIcon from "@/components/ButtonIcon";

const defaults = { dailyAnswerGoal: 10, dailyCorrectGoal: 7, multiplayerQuestionSeconds: 30, aiDailyLimit: 50 };

export default function AdminSettingsPage() {
  const [form, setForm] = useState(defaults);
  const [status, setStatus] = useState("กำลังโหลด...");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminRequest("/api/admin/settings").then((result) => {
      setForm({ ...defaults, ...(result.settings || {}) });
      setStatus("");
    }).catch((error) => setStatus(`⚠️ ${error.message}`));
  }, []);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setStatus("กำลังบันทึก...");
    try {
      const result = await adminRequest("/api/admin/settings", { method: "PUT", body: JSON.stringify(form) });
      setForm(result.settings);
      setStatus(`✅ ${result.message}`);
    } catch (error) {
      setStatus(`⚠️ ${error.message}`);
    } finally { setSaving(false); }
  }

  return <main className="shell"><div className="frame">
    <header className="pageToolbar"><div className="pageTitle"><ButtonIcon name="settings" className="brandIcon" /> ตั้งค่าการเรียน</div><Link className="btn" href="/admin"><ButtonIcon name="back" /> หน้าผู้ดูแล</Link></header>
    <section className="content adminManager">
      <div className="panel adminIntro"><span className="eyebrow">APP SETTINGS</span><h1>ตั้งค่าระบบจากหน้า Admin</h1><p>ค่าที่บันทึกจะเก็บใน Firestore ผ่าน Server โดยไม่ต้องเข้า Firebase Console</p></div>
      <form className="panel adminForm" onSubmit={save}>
        <div className="adminFieldGrid">
          <label><span>Daily Mission · จำนวนข้อที่ต้องตอบ</span><input type="number" min="1" max="100" value={form.dailyAnswerGoal} onChange={(e) => setForm((v) => ({ ...v, dailyAnswerGoal: Number(e.target.value) }))} /></label>
          <label><span>Daily Mission · จำนวนข้อที่ต้องตอบถูก</span><input type="number" min="1" max={form.dailyAnswerGoal || 100} value={form.dailyCorrectGoal} onChange={(e) => setForm((v) => ({ ...v, dailyCorrectGoal: Number(e.target.value) }))} /></label>
          <label><span>Multiplayer · เวลาแต่ละข้อ (วินาที)</span><input type="number" min="10" max="180" value={form.multiplayerQuestionSeconds} onChange={(e) => setForm((v) => ({ ...v, multiplayerQuestionSeconds: Number(e.target.value) }))} /></label>
          <label><span>ตรวจโค้ดอัตโนมัติ · จำกัดต่อคน/วัน</span><input type="number" min="1" max="500" value={form.aiDailyLimit} onChange={(e) => setForm((v) => ({ ...v, aiDailyLimit: Number(e.target.value) }))} /></label>
        </div>
        <div className="adminInfo">ค่า Multiplayer จะใช้ทั้งฝั่งหน้าจอและ Server ตรวจเวลาเดียวกัน เพื่อไม่ให้เวลาแสดงกับเวลาตรวจคำตอบไม่ตรงกัน</div>
        <div className="adminSubmitRow"><button className="btn primary" disabled={saving}>บันทึกค่าระบบ</button></div>
      </form>
      {status && <div className="panel adminInfo">{status}</div>}
    </section>
  </div></main>;
}
