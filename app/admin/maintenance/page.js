"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminRequest } from "@/lib/admin-client";
import ButtonIcon from "@/components/ButtonIcon";

export default function AdminMaintenancePage() {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("กำลังตรวจโครงสร้างข้อมูล...");

  async function load() {
    setMessage("กำลังตรวจโครงสร้างข้อมูล...");
    try {
      const result = await adminRequest("/api/admin/maintenance");
      setData(result);
      setMessage("");
    } catch (error) {
      setMessage(`⚠️ ${error.message}`);
    }
  }

  useEffect(() => { load(); }, []);

  return <main className="shell"><div className="frame">
    <header className="pageToolbar"><div className="pageTitle"><ButtonIcon name="settings" className="brandIcon" /> สถานะระบบ</div><Link className="btn" href="/admin"><ButtonIcon name="back" /> หน้าผู้ดูแล</Link></header>
    <section className="content adminManager">
      <div className="panel adminIntro"><span className="eyebrow">CURRENT FIRESTORE</span><h1>ตรวจโครงสร้างข้อมูลปัจจุบัน</h1><p>ระบบใช้ <code>missions</code> เป็นคลัง Mission และใช้ <code>questionBank/chN/questions</code> เป็นแหล่งคำถามหลัก</p></div>
      {data && <div className="adminStatusGrid">
        <div className="panel adminStatusCard"><span>Missions</span><b>{data.missions?.unifiedCount ?? 0}</b><small>collection missions</small></div>
        <div className="panel adminStatusCard"><span>Chapters</span><b>{data.chapterCount ?? 0}</b><small>collection chapters</small></div>
        <div className="panel adminStatusCard"><span>Question Banks</span><b>{data.questionBankCount ?? 0}</b><small>questionBank chapter documents</small></div>
        <div className="panel adminStatusCard"><span>Users</span><b>{data.userCount ?? 0}</b><small>collection users</small></div>
      </div>}
      <div className="panel adminForm">
        <h2>ตรวจสถานะใหม่</h2><p>หน้านี้ตรวจเฉพาะโครงสร้างที่ระบบใช้งานจริงและแสดงสถานะฐานข้อมูลปัจจุบัน</p>
        <button className="btn primary" onClick={load}>↻ Refresh Database Status</button>
      </div>
      {message && <div className="panel adminInfo">{message}</div>}
    </section>
  </div></main>;
}
