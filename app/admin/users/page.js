"use client";

import { getExpProgress } from "@/lib/exp-progress";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { adminRequest } from "@/lib/admin-client";
import ButtonIcon from "@/components/ButtonIcon";

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("กำลังโหลดผู้ใช้...");
  const [busy, setBusy] = useState("");

  async function load() {
    try {
      const result = await adminRequest("/api/admin/users");
      setUsers(result.users || []);
      setMessage("");
    } catch (error) { setMessage(`⚠️ ${error.message}`); }
  }
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => `${u.username} ${u.email} ${u.uid}`.toLowerCase().includes(q));
  }, [users, query]);

  async function editUsername(user) {
    const username = window.prompt("Username ใหม่", user.username || "");
    if (username == null) return;
    setBusy(user.uid);
    try { const r = await adminRequest("/api/admin/users", { method: "PUT", body: JSON.stringify({ uid: user.uid, username }) }); setMessage(`✅ ${r.message}`); await load(); }
    catch (e) { setMessage(`⚠️ ${e.message}`); } finally { setBusy(""); }
  }

  async function resetProgress(user) {
    if (!window.confirm(`รีเซ็ต Progress ของ ${user.username || user.email} หรือไม่?`)) return;
    setBusy(user.uid);
    try { const r = await adminRequest("/api/admin/users", { method: "POST", body: JSON.stringify({ action: "resetProgress", uid: user.uid }) }); setMessage(`✅ ${r.message}`); await load(); }
    catch (e) { setMessage(`⚠️ ${e.message}`); } finally { setBusy(""); }
  }

  async function toggleDisabled(user) {
    setBusy(user.uid);
    try { const r = await adminRequest("/api/admin/users", { method: "POST", body: JSON.stringify({ action: "setDisabled", uid: user.uid, disabled: !user.disabled }) }); setMessage(`✅ ${r.message}`); await load(); }
    catch (e) { setMessage(`⚠️ ${e.message}`); } finally { setBusy(""); }
  }

  async function toggleAdmin(user) {
    if (!window.confirm(`${user.admin ? "ยกเลิก" : "ให้"}สิทธิ์ Admin แก่ ${user.email || user.username} หรือไม่?`)) return;
    setBusy(user.uid);
    try { const r = await adminRequest("/api/admin/users", { method: "POST", body: JSON.stringify({ action: "setAdmin", uid: user.uid, enabled: !user.admin }) }); setMessage(`✅ ${r.message}`); await load(); }
    catch (e) { setMessage(`⚠️ ${e.message}`); } finally { setBusy(""); }
  }

  async function simpleAction(user, action, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(user.uid);
    try { const r = await adminRequest("/api/admin/users", { method: "POST", body: JSON.stringify({ action, uid: user.uid }) }); setMessage(`✅ ${r.message}`); }
    catch (e) { setMessage(`⚠️ ${e.message}`); } finally { setBusy(""); }
  }

  async function deleteUser(user) {
    const confirm = window.prompt(`ลบบัญชี ${user.email || user.username} ถาวร\nพิมพ์ UID นี้เพื่อยืนยัน:\n${user.uid}`);
    if (confirm !== user.uid) return;
    setBusy(user.uid);
    try { const r = await adminRequest("/api/admin/users", { method: "DELETE", body: JSON.stringify({ uid: user.uid, confirm }) }); setMessage(`✅ ${r.message}`); await load(); }
    catch (e) { setMessage(`⚠️ ${e.message}`); } finally { setBusy(""); }
  }

  return <main className="shell"><div className="frame">
    <header className="pageToolbar"><div className="pageTitle"><ButtonIcon name="users" className="brandIcon" /> จัดการผู้ใช้งาน</div><Link className="btn" href="/admin"><ButtonIcon name="back" /> หน้าผู้ดูแล</Link></header>
    <section className="content adminManager">
      <div className="panel adminIntro"><span className="eyebrow">USER MANAGEMENT</span><h1>จัดการผู้ใช้จากใน App</h1><p>แก้ Username, รีเซ็ต Progress, ระงับบัญชี และลบบัญชีได้โดยไม่ต้องเข้า Firebase Console</p><input className="field" placeholder="ค้นหา Username / Email / UID" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      {message && <div className="panel adminInfo">{message}</div>}
      <div className="adminUserList">
        {shown.map((user) => <article className="panel adminUserCard" key={user.uid}>
          <div className="adminUserIdentity"><span className="eyebrow">{user.admin ? "ADMIN" : user.disabled ? "SUSPENDED" : "ACTIVE"}</span><h3>{user.username || "ยังไม่มี Username"}</h3><p>{user.email || "-"}</p><small>UID: {user.uid}</small></div>
          <div className="adminUserStats"><span>Lv.<b>{user.level}</b></span><span>EXP <b>{user.exp}/{getExpProgress(user.totalExp).requiredExp}</b></span><span>Total <b>{user.totalExp}</b></span><span>CH <b>{user.highestStage}</b></span></div>
          <div className="row adminUserActions">
            <button className="btn" disabled={busy===user.uid} onClick={() => editUsername(user)}>Username</button>
            <button className="btn gold" disabled={busy===user.uid} onClick={() => resetProgress(user)}>↻ Reset Progress</button>
            <button className="btn" disabled={busy===user.uid} onClick={() => toggleDisabled(user)}>{user.disabled ? "✓ เปิดบัญชี" : "⏸ ระงับ"}</button>
            <button className="btn" disabled={busy===user.uid} onClick={() => toggleAdmin(user)}>{user.admin ? "− ถอน Admin" : "+ ให้ Admin"}</button>
            <button className="btn" disabled={busy===user.uid} onClick={() => simpleAction(user, "resetAiUsage", `รีเซ็ตโควตาตรวจโค้ดของ ${user.username || user.email}?`)}>Reset โควตาตรวจโค้ด</button>
            <button className="btn" disabled={busy===user.uid} onClick={() => simpleAction(user, "clearMatchHistory", `ล้างประวัติ Multiplayer ของ ${user.username || user.email}?`)}>ล้าง History</button>
            <button className="btn danger" disabled={busy===user.uid} onClick={() => deleteUser(user)}>ลบบัญชี</button>
          </div>
        </article>)}
        {!message && shown.length === 0 && <div className="panel emptyState">ไม่พบผู้ใช้</div>}
      </div>
    </section>
  </div></main>;
}
