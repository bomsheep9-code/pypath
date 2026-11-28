"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { adminRequest, loadAdminChapters } from "@/lib/admin-client";
import ButtonIcon from "@/components/ButtonIcon";
import { debugTargetsForMission } from "@/lib/debug-test-utils";

const typeMeta = {
  code: { icon: "code", title: "Code Challenge" },
  debug: { icon: "bug", title: "Debug Mission" },
  final: { icon: "crown", title: "Final Chapter Challenge" },
};
const blankForm = (kind = "code", chapterId = 1) => ({
  id: "", source: "admin", active: true, requiredForProgress: false, order: "", kind, chapterId, title: "", skill: "Python",
  difficulty: kind === "final" ? "Final" : kind === "debug" ? "Debug" : "Practice",
  prompt: "", gradingCriteria: "", starterCode: "", hints: ["", "", ""], sampleTests: kind === "debug" ? [{ input: "", expected: "" }] : [], exp: kind === "final" ? 80 : 25,
});

function AdminQuestionsContent() {
  const params = useSearchParams();
  const requestedKind = params.get("kind");
  const initialKind = typeMeta[requestedKind] ? requestedKind : "code";
  const requestedChapter = Number(params.get("chapter") || 1);
  const initialChapter = Number.isInteger(requestedChapter) && requestedChapter >= 1 ? requestedChapter : 1;
  const [chapters, setChapters] = useState([]);
  const [kind, setKind] = useState(initialKind);
  const [status, setStatus] = useState("checking");
  const [missions, setMissions] = useState([]);
  const [form, setForm] = useState(() => blankForm(initialKind, initialChapter));
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [showHidden, setShowHidden] = useState(true);
  const [query, setQuery] = useState("");
  const editing = Boolean(form.id);

  async function load(nextKind = kind) {
    setMessage("กำลังโหลดคลังโจทย์รวม...");
    try {
      const result = await adminRequest(`/api/admin/missions?kind=${nextKind}`);
      setMissions(result.missions || []);
      setStatus("allowed");
      setMessage("");
    } catch (error) {
      setStatus(error.message.includes("ไม่มีสิทธิ์") ? "denied" : "error");
      setMessage(error.message);
    }
  }

  useEffect(() => { load(initialKind); loadAdminChapters().then(setChapters).catch(() => {}); }, []);

  function changeKind(nextKind) {
    setKind(nextKind); setForm(blankForm(nextKind, form.chapterId)); setMissions([]); load(nextKind);
    window.history.replaceState(null, "", `/admin/questions?kind=${nextKind}`);
  }
  function update(name, value) { setForm((current) => ({ ...current, [name]: value })); }
  function updateSampleTest(index, field, value) { setForm((current) => ({ ...current, sampleTests: (current.sampleTests || []).map((item, i) => i === index ? { ...item, [field]: value } : item) })); }
  function updateHint(index, value) { setForm((current) => ({ ...current, hints: current.hints.map((item, i) => i === index ? value : item) })); }

  async function submit(event) {
    event.preventDefault(); setSaving(true); setMessage(editing ? "กำลังบันทึกการแก้ไข..." : "กำลังเพิ่มโจทย์...");
    try {
      const result = await adminRequest("/api/admin/missions", { method: editing ? "PUT" : "POST", body: JSON.stringify(form) });
      setMessage(`✅ ${result.message}`); setForm(blankForm(kind, form.chapterId)); await load(kind);
    } catch (error) { setMessage(`⚠️ ${error.message}`); }
    finally { setSaving(false); }
  }

  function edit(mission) {
    setForm({
      ...blankForm(kind, mission.chapterId), ...mission, kind,
      active: mission.active !== false,
      requiredForProgress: mission.source === "official" ? mission.requiredForProgress !== false : mission.requiredForProgress === true,
      hints: [...(mission.hints || []), "", ""].slice(0, 3),
      sampleTests: kind === "debug" ? debugTargetsForMission(mission) : [],
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function hide(mission) {
    if (!window.confirm(`ปิดใช้งาน “${mission.title}” หรือไม่? ผู้เรียนจะไม่เห็น แต่ Admin เปิดกลับได้`)) return;
    try {
      const result = await adminRequest("/api/admin/missions", { method: "DELETE", body: JSON.stringify({ id: mission.id }) });
      setMessage(`✅ ${result.message}`); if (form.id === mission.id) setForm(blankForm(kind, form.chapterId)); await load(kind);
    } catch (error) { setMessage(`⚠️ ${error.message}`); }
  }

  async function hardDelete(mission) {
    const confirm = window.prompt(`ลบถาวร “${mission.title}”\nพิมพ์รหัสนี้เพื่อยืนยัน:\n${mission.id}`);
    if (confirm !== mission.id) return;
    try {
      const result = await adminRequest("/api/admin/missions", { method: "DELETE", body: JSON.stringify({ id: mission.id, hard: true, confirm }) });
      setMessage(`✅ ${result.message}`); if (form.id === mission.id) setForm(blankForm(kind, form.chapterId)); await load(kind);
    } catch (error) { setMessage(`⚠️ ${error.message}`); }
  }

  const visibleMissions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return missions.filter((mission) => {
      if (!showHidden && mission.active === false) return false;
      if (!q) return true;
      return `${mission.title || ""} ${mission.prompt || ""} ${mission.skill || ""} ${mission.id || ""} ${mission.chapterId || ""}`.toLowerCase().includes(q);
    });
  }, [missions, showHidden, query]);
  const meta = typeMeta[kind];
  if (status === "checking") return <main className="shell"><div className="frame"><section className="content"><div className="panel">กำลังตรวจสิทธิ์ Admin...</div></section></div></main>;
  if (status === "denied") return <main className="shell"><div className="frame"><section className="content resultScreen"><h1>Admin only</h1><p>{message}</p><Link className="btn" href="/">← Home</Link></section></div></main>;

  return <main className="shell"><div className="frame">
    <header className="pageToolbar"><div className="pageTitle"><ButtonIcon name={kind === "debug" ? "bug" : kind === "final" ? "crown" : "code"} className="brandIcon" /> จัดการโจทย์</div><div className="row"><Link className="btn" href="/admin"><ButtonIcon name="back" /> หน้าผู้ดูแล</Link><Link className="btn" href={kind === "code" ? "/code-challenge" : kind === "debug" ? "/debug" : "/final-chapter"}><ButtonIcon name="user" /> ดูหน้าผู้เรียน</Link></div></header>
    <section className="content adminManager">
      <div className="panel adminIntro"><span className="eyebrow">จัดการเนื้อหา</span><h1>คลังโจทย์</h1><p>เลือกประเภทโจทย์เพื่อเพิ่มข้อใหม่ หรือแก้ไขข้อที่มีอยู่ด้านล่าง</p></div>
      <nav className="adminTabs" aria-label="เลือกประเภทโจทย์">{Object.entries(typeMeta).map(([key, item]) => <button type="button" key={key} className={`btn ${kind === key ? "primary" : ""}`} onClick={() => changeKind(key)}><ButtonIcon name={item.icon} /> {item.title}</button>)}</nav>

      <form className="panel adminForm" onSubmit={submit}>
        <div className="adminFormHead"><div><span className="eyebrow">{editing ? `${form.source === "official" ? "แก้ไขโจทย์หลัก" : "แก้ไขโจทย์เพิ่มเติม"}` : "โจทย์ใหม่"}</span><h1>{editing ? `แก้ไข: ${form.title}` : `เพิ่ม ${meta.title} · Chapter ${form.chapterId}`}</h1>{editing && <small>ID: {form.id}</small>}</div>{editing && <button type="button" className="btn" onClick={() => setForm(blankForm(kind, form.chapterId))}>ยกเลิกการแก้ไข</button>}</div>
        <div className="adminFieldGrid">
          <label><span>Chapter</span><select value={form.chapterId} onChange={(e) => update("chapterId", Number(e.target.value))}>{(chapters.length ? chapters.map((ch) => ch.id) : [form.chapterId]).map((id) => <option key={id} value={id}>Chapter {id}</option>)}</select></label>
          <label><span>ชื่อโจทย์</span><input required value={form.title} onChange={(e) => update("title", e.target.value)} /></label>
          <label><span>ทักษะ</span><input required value={form.skill} onChange={(e) => update("skill", e.target.value)} /></label>
          <label><span>EXP ครั้งแรก</span><input type="number" min="0" max="200" value={form.exp} onChange={(e) => update("exp", Number(e.target.value))} /></label>
          <label><span>ลำดับใน Chapter</span><input type="number" min="1" value={form.order ?? ""} onChange={(e) => update("order", e.target.value === "" ? "" : Number(e.target.value))} placeholder="อัตโนมัติ" /></label>
        </div>
        <label><span>คำอธิบายโจทย์</span><textarea required rows="3" value={form.prompt} onChange={(e) => update("prompt", e.target.value)} /></label>
        <label><span>Starter Code {kind === "debug" ? "(โค้ดที่มี Bug)" : ""}</span><textarea className="adminCodeInput" rows="8" spellCheck="false" value={form.starterCode} onChange={(e) => update("starterCode", e.target.value)} /></label>
        {kind === "debug" && <fieldset className="adminHints adminSampleTests"><legend>ผลลัพธ์เป้าหมายของ Debug Mission</legend>
          <p className="adminHintsHelp">กำหนด Output ที่ต้องการให้โค้ดแสดง ผู้เรียนจะเห็นเป้าหมายและลองรันโค้ดให้ได้ผลตรงกัน (เพิ่มเป้าหมายได้สูงสุด 5 รายการ)</p>
          {(form.sampleTests || []).map((test, index) => <div className="adminSampleTestRow" key={index}>
            <strong>เป้าหมาย {index + 1}</strong>
            <label>ข้อมูลนำเข้า (ถ้าโค้ดใช้ input())<textarea rows="2" value={test.input || ""} onChange={(e) => updateSampleTest(index, "input", e.target.value)} placeholder="ค่า Input, เว้นว่างได้"/></label>
            <label>Output เป้าหมาย<textarea rows="2" value={test.expected || ""} onChange={(e) => updateSampleTest(index, "expected", e.target.value)} placeholder="ค่า Output ที่ถูกต้อง"/></label>
            <button type="button" className="btn" onClick={() => update("sampleTests", form.sampleTests.filter((_, i) => i !== index))}>ลบเป้าหมาย</button>
          </div>)}
          {(form.sampleTests || []).length < 5 && <button type="button" className="btn" onClick={() => update("sampleTests", [...(form.sampleTests || []), { input: "", expected: "" }])}>+ เพิ่มผลลัพธ์เป้าหมาย</button>}
        </fieldset>}
        <fieldset className="adminHints"><legend>คำใบ้ 3 ระดับ</legend><p className="adminHintsHelp">เรียงจากแนะแนวทาง ไปจนถึงชี้จุดที่ต้องแก้</p><div className="adminHintsGrid">{form.hints.map((hint, index) => <label key={index}><span>คำใบ้ระดับ {index + 1}</span><textarea rows="3" placeholder={["แนะนำแนวคิดที่ควรทบทวน", "ชี้ตำแหน่งหรือเงื่อนไขที่ควรตรวจ", "อธิบายแนวทางแก้ให้ชัดเจนขึ้น"][index]} value={hint} onChange={(e) => updateHint(index, e.target.value)} /></label>)}</div></fieldset>
        {editing && <div className="adminToggleRow"><label><input type="checkbox" checked={form.active !== false} onChange={(e) => update("active", e.target.checked)} /> เปิดใช้งาน</label><label><input type="checkbox" checked={form.requiredForProgress === true} onChange={(e) => update("requiredForProgress", e.target.checked)} /> บังคับสำหรับ Progress</label></div>}
        <div className="adminSubmitRow"><button className="btn primary" disabled={saving}>{saving ? "กำลังบันทึก..." : editing ? "บันทึกการแก้ไข" : `เพิ่ม ${meta.title}`}</button><span>{message}</span></div>
      </form>

      <section className="panel adminList"><div className="adminListHead"><div><span className="eyebrow">โจทย์ทั้งหมด</span><h2>{meta.title} ({missions.filter((m) => m.active !== false).length} เปิดใช้ / {missions.length} ทั้งหมด)</h2></div><div className="row"><input className="adminMiniSearch" placeholder="ค้นหาชื่อโจทย์ / ID" value={query} onChange={(e) => setQuery(e.target.value)} /><label className="adminInlineCheck"><input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> แสดงที่ปิดไว้</label><button className="btn" onClick={() => load(kind)}>↻ โหลดใหม่</button></div></div>
        {visibleMissions.length === 0 ? <p>ยังไม่มีโจทย์ประเภทนี้</p> : <div className="adminMissionGrid">{visibleMissions.map((mission) => <article className={`adminMissionCard ${mission.active === false ? "isInactive" : ""}`} key={mission.id}>
          <div><div className="adminBadgeRow"><span className={`adminSourceBadge ${mission.source === "official" ? "official" : "admin"}`}>{mission.source === "official" ? "ORIGINAL" : "ADMIN"}</span>{mission.active === false && <span className="adminSourceBadge inactive">OFF</span>}</div><span className="eyebrow">CH {mission.chapterId} · {mission.skill}</span><h3>{mission.title}</h3><p>{mission.prompt}</p><small>รางวัล +{mission.exp} EXP · {mission.id}</small></div>
          <div className="row"><button className="btn" onClick={() => edit(mission)}>แก้ไข</button>{mission.active !== false && <button className="btn gold" onClick={() => hide(mission)}>ปิดใช้</button>}<button className="btn danger" onClick={() => hardDelete(mission)}>ลบถาวร</button></div>
        </article>)}</div>}
      </section>
    </section>
  </div></main>;
}

export default function AdminQuestionsPage() {
  return <Suspense fallback={<main className="shell"><p>กำลังโหลด...</p></main>}><AdminQuestionsContent /></Suspense>;
}
