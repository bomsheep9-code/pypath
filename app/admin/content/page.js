"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { adminRequest } from "@/lib/admin-client";
import ButtonIcon from "@/components/ButtonIcon";

const STAGES = [
  { id: 1, label: "ด่าน 1 · พื้นฐาน (Foundation)" },
  { id: 2, label: "ด่าน 2 · ประยุกต์ (Application)" },
  { id: 3, label: "ด่าน 3 · สรุป (Final)" },
];
const RESPONSE_TYPES = [
  { id: "choice", label: "เลือกคำตอบ" },
  { id: "fill_blank", label: "เติมคำ" },
  { id: "output", label: "ทาย Output" },
  { id: "code_order", label: "เรียง Code" },
  { id: "matching", label: "โยงเส้นจับคู่" },
];

const lines = (value) => String(value || "").split("\n").map((item) => item.trim()).filter(Boolean);
const blankChapter = () => ({ id: null, order: "", title: "", icon: "📘", description: "", objectivesText: "", published: false });
const blankLesson = () => ({ title: "", summary: "", keyPointsText: "", examples: [], tip: "" });
const blankQuestion = (stage = 1) => ({
  id: null, order: "", stage, responseType: "choice", question: "", code: "", skill: "", difficulty: "", exp: 10, hint: "", explanation: "",
  choices: ["", "", "", ""], answer: 0, answerText: "", acceptedText: "", orderText: "", matchPairs: [{ left: "", right: "" }, { left: "", right: "" }], active: true,
});

function questionToForm(question) {
  return {
    ...blankQuestion(question.stage),
    ...question,
    responseType: question.responseType || "choice",
    choices: question.choices?.length ? [...question.choices] : ["", "", "", ""],
    answer: Number(question.answer || 0),
    answerText: question.answerText || "",
    acceptedText: (question.acceptedAnswers || []).filter((item) => item !== question.answerText).join("\n"),
    orderText: (question.orderLines || []).join("\n"),
    matchPairs: question.matchPairs?.length ? question.matchPairs.map((pair) => ({ ...pair })) : blankQuestion().matchPairs,
    active: question.active !== false,
  };
}

function formToQuestion(form, chapterId) {
  const base = {
    type: "question", chapterId, id: form.id, order: form.order === "" ? undefined : Number(form.order), stage: Number(form.stage), responseType: form.responseType,
    question: form.question, code: form.code, skill: form.skill, difficulty: form.difficulty, exp: Number(form.exp),
    hint: form.hint, explanation: form.explanation, active: form.active,
  };
  if (form.responseType === "choice") return { ...base, choices: form.choices, answer: Number(form.answer) };
  if (form.responseType === "fill_blank" || form.responseType === "output") return { ...base, answerText: form.answerText, acceptedAnswers: lines(form.acceptedText) };
  if (form.responseType === "code_order") return { ...base, orderLines: String(form.orderText || "").split("\n").filter((item) => item.trim()) };
  return { ...base, matchPairs: form.matchPairs };
}

function AdminContent() {
  const params = useSearchParams();
  const [status, setStatus] = useState("checking");
  const [message, setMessage] = useState("");
  const [chapters, setChapters] = useState([]);
  const [selected, setSelected] = useState(Number(params.get("chapter")) || null);
  const [chapterForm, setChapterForm] = useState(blankChapter());
  const [lessonForm, setLessonForm] = useState(blankLesson());
  const [questions, setQuestions] = useState([]);
  const [questionForm, setQuestionForm] = useState(blankQuestion());
  const [needsMigration, setNeedsMigration] = useState(false);
  const [busy, setBusy] = useState(false);
  const creating = selected === "new";

  async function loadChapters(nextSelected = selected) {
    try {
      const result = await adminRequest("/api/admin/content?type=chapters");
      setChapters(result.chapters || []);
      setStatus("allowed");
      if (!nextSelected && result.chapters?.length) setSelected(result.chapters[0].id);
    } catch (error) {
      setStatus(error.message.includes("ไม่มีสิทธิ์") ? "denied" : "error");
      setMessage(error.message);
    }
  }

  async function loadChapter(chapterId) {
    setMessage("กำลังโหลดข้อมูลบท...");
    try {
      const result = await adminRequest(`/api/admin/content?type=chapter&chapterId=${chapterId}`);
      const { chapter, lesson } = result;
      setChapterForm({ ...chapter, objectivesText: (chapter.objectives || []).join("\n") });
      setLessonForm({ ...lesson, keyPointsText: (lesson.keyPoints || []).join("\n"), examples: lesson.examples || [] });
      setQuestions(result.questions || []);
      setNeedsMigration(Boolean(result.needsMigration));
      setQuestionForm(blankQuestion());
      setMessage("");
    } catch (error) { setMessage(`⚠️ ${error.message}`); }
  }

  useEffect(() => { loadChapters(); }, []);
  useEffect(() => {
    if (creating) { setChapterForm(blankChapter()); setLessonForm(blankLesson()); setQuestions([]); setNeedsMigration(false); return; }
    if (selected) {
      loadChapter(selected);
      window.history.replaceState(null, "", `/admin/content?chapter=${selected}`);
    }
  }, [selected]);

  async function run(label, task) {
    setBusy(true);
    setMessage(label);
    try {
      const result = await task();
      setMessage(`✅ ${result.message}`);
      return result;
    } catch (error) {
      setMessage(`⚠️ ${error.message}`);
      return null;
    } finally { setBusy(false); }
  }

  async function saveChapter(event) {
    event.preventDefault();
    const body = { type: "chapter", id: chapterForm.id, order: chapterForm.order === "" ? undefined : Number(chapterForm.order), title: chapterForm.title, icon: chapterForm.icon, description: chapterForm.description, objectives: lines(chapterForm.objectivesText), published: chapterForm.published };
    const result = await run("กำลังบันทึกบท...", () => adminRequest("/api/admin/content", { method: creating ? "POST" : "PUT", body: JSON.stringify(body) }));
    if (!result) return;
    await loadChapters(result.id);
    if (creating) setSelected(result.id); else await loadChapter(result.id);
    setMessage(`✅ ${result.message}`);
  }

  async function deleteChapter() {
    const id = chapterForm.id;
    if (!id) return;
    const typed = window.prompt(`ลบบท ${id} "${chapterForm.title}" ถาวร?\n\nจะลบบทเรียน คำถามทุกข้อ และโจทย์ Code / Debug / Final ของบทนี้ด้วย กู้คืนไม่ได้\n(ถ้าแค่อยากซ่อน ให้เอาติ๊ก published ออกแทน)\n\nพิมพ์เลข ${id} เพื่อยืนยัน`);
    if (typed === null) return;
    if (Number(typed.trim()) !== id) { setMessage("⚠️ เลขบทไม่ตรง ยกเลิกการลบ"); return; }
    const result = await run("กำลังลบบท...", () => adminRequest("/api/admin/content", { method: "DELETE", body: JSON.stringify({ type: "chapter", id, confirm: id }) }));
    if (!result) return;
    const list = await adminRequest("/api/admin/content?type=chapters").catch(() => ({ chapters: [] }));
    setChapters(list.chapters || []);
    setSelected(list.chapters?.[0]?.id || "new");
    setMessage(`✅ ${result.message}`);
  }

  async function saveLesson(event) {
    event.preventDefault();
    const body = { type: "lesson", chapterId: selected, title: lessonForm.title, summary: lessonForm.summary, keyPoints: lines(lessonForm.keyPointsText), examples: lessonForm.examples, tip: lessonForm.tip };
    await run("กำลังบันทึกบทเรียน...", () => adminRequest("/api/admin/content", { method: "PUT", body: JSON.stringify(body) }));
  }

  async function saveQuestion(event) {
    event.preventDefault();
    const editing = Boolean(questionForm.id);
    const result = await run("กำลังบันทึกคำถาม...", () => adminRequest("/api/admin/content", { method: editing ? "PUT" : "POST", body: JSON.stringify(formToQuestion(questionForm, selected)) }));
    if (result) { await loadChapter(selected); loadChapters(selected); setMessage(`✅ ${result.message}`); }
  }

  async function hideQuestion(question) {
    if (!window.confirm(`ซ่อนคำถามข้อ ${question.id} หรือไม่? (ผู้เล่นจะไม่เห็นข้อนี้ แต่กู้คืนได้)`)) return;
    const result = await run("กำลังซ่อนคำถาม...", () => adminRequest("/api/admin/content", { method: "DELETE", body: JSON.stringify({ type: "question", chapterId: selected, id: question.id }) }));
    if (result) { await loadChapter(selected); loadChapters(selected); setMessage(`✅ ${result.message}`); }
  }


  async function deleteQuestionPermanently(question) {
    const typed = window.prompt(`ลบคำถามข้อ ${question.id} ถาวร?\nพิมพ์เลข ${question.id} เพื่อยืนยัน`);
    if (typed === null || String(typed).trim() !== String(question.id)) return;
    const result = await run("กำลังลบคำถาม...", () => adminRequest("/api/admin/content", { method: "DELETE", body: JSON.stringify({ type: "question", chapterId: selected, id: question.id, hard: true, confirm: question.id }) }));
    if (result) { await loadChapter(selected); loadChapters(selected); setMessage(`✅ ${result.message}`); }
  }

  const q = questionForm;
  const setQ = (name, value) => setQuestionForm((current) => ({ ...current, [name]: value }));
  const setLesson = (name, value) => setLessonForm((current) => ({ ...current, [name]: value }));
  const setChapter = (name, value) => setChapterForm((current) => ({ ...current, [name]: value }));

  if (status === "checking") return <main className="shell"><div className="frame"><section className="content"><div className="panel">กำลังตรวจสิทธิ์ Admin...</div></section></div></main>;
  if (status === "denied") return <main className="shell"><div className="frame"><section className="content resultScreen"><h1>Admin only</h1><p>{message}</p><Link className="btn" href="/">← Home</Link></section></div></main>;

  return <main className="shell"><div className="frame">
    <header className="pageToolbar"><div className="pageTitle"><ButtonIcon name="book" className="brandIcon" /> ADMIN · บทเรียน & คำถาม</div><div className="row"><Link className="btn" href="/admin"><ButtonIcon name="back" /> หน้าผู้ดูแล</Link><Link className="btn" href="/chapter"><ButtonIcon name="user" /> ดูหน้าผู้เรียน</Link></div></header>
    <section className="content adminManager">
      <nav className="adminTabs" aria-label="เลือกบท">
        {chapters.map((chapter) => <button type="button" key={chapter.id} className={`btn ${selected === chapter.id ? "primary" : ""}`} onClick={() => setSelected(chapter.id)}>
          {chapter.icon} บท {chapter.id}{chapter.published ? "" : " (ซ่อน)"}
        </button>)}
        <button type="button" className={`btn ${creating ? "gold" : ""}`} onClick={() => setSelected("new")}>+ เพิ่มบทใหม่</button>
      </nav>
      {message && <div className="panel adminInfo">{message}</div>}
      {status === "error" && <div className="panel adminInfo">ตรวจการเชื่อมต่อ Firestore และเปิด Database Status เพื่อตรวจโครงสร้างข้อมูลปัจจุบัน</div>}

      <form className="panel adminForm" onSubmit={saveChapter}>
        <div className="adminFormHead"><div><span className="eyebrow">{creating ? "NEW CHAPTER" : `CHAPTER ${chapterForm.id ?? ""}`}</span><h1>{creating ? "เพิ่มบทใหม่" : "ข้อมูลบท"}</h1></div></div>
        <div className="adminFieldGrid">
          <label><span>ชื่อบท</span><input required value={chapterForm.title} onChange={(e) => setChapter("title", e.target.value)} placeholder="เช่น Functions" /></label>
          <label><span>ไอคอน (emoji)</span><input value={chapterForm.icon} onChange={(e) => setChapter("icon", e.target.value)} /></label>
          <label><span>ลำดับแสดงผล</span><input type="number" min="1" value={chapterForm.order ?? ""} onChange={(e) => setChapter("order", e.target.value === "" ? "" : Number(e.target.value))} placeholder="อัตโนมัติ" /></label>
        </div>
        <label><span>คำอธิบายสั้น</span><input value={chapterForm.description} onChange={(e) => setChapter("description", e.target.value)} /></label>
        <label><span>จุดประสงค์การเรียนรู้ (1 บรรทัด = 1 ข้อ)</span><textarea rows="3" value={chapterForm.objectivesText} onChange={(e) => setChapter("objectivesText", e.target.value)} /></label>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={chapterForm.published} onChange={(e) => setChapter("published", e.target.checked)} /><span>เปิดให้ผู้เล่นเห็น (published)</span></label>
        {!creating && <small>จำนวนคำถามที่เปิดใช้: {STAGES.map((stage) => `ด่าน ${stage.id} = ${chapterForm.questionCounts?.[stage.id] || 0}`).join(" · ")}</small>}
        <div className="adminSubmitRow"><button className="btn primary" disabled={busy}>{creating ? "สร้างบท" : "บันทึกข้อมูลบท"}</button>{!creating && chapterForm.id && <button type="button" className="btn danger" disabled={busy} onClick={deleteChapter} style={{ marginLeft: "auto" }}>ลบบทนี้</button>}</div>
      </form>

      {!creating && selected && <>
        <form className="panel adminForm" onSubmit={saveLesson}>
          <div className="adminFormHead"><div><span className="eyebrow">LESSON</span><h1>เนื้อหาบทเรียน</h1></div></div>
          <label><span>หัวข้อบทเรียน</span><input value={lessonForm.title} onChange={(e) => setLesson("title", e.target.value)} /></label>
          <label><span>สรุปเนื้อหา</span><textarea rows="3" value={lessonForm.summary} onChange={(e) => setLesson("summary", e.target.value)} /></label>
          <label><span>แนวคิดสำคัญ (1 บรรทัด = 1 ข้อ)</span><textarea rows="4" value={lessonForm.keyPointsText} onChange={(e) => setLesson("keyPointsText", e.target.value)} /></label>
          <fieldset><legend>ตัวอย่างโค้ด</legend>
            {lessonForm.examples.map((example, index) => <div className="adminTestRow" key={index}>
              <label><span>ชื่อ</span><input value={example.title} onChange={(e) => setLesson("examples", lessonForm.examples.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} /></label>
              <label><span>โค้ด</span><textarea className="adminCodeInput" rows="3" spellCheck="false" value={example.code} onChange={(e) => setLesson("examples", lessonForm.examples.map((item, i) => i === index ? { ...item, code: e.target.value } : item))} /></label>
              <label><span>Input ตัวอย่าง (ถ้ามี)</span><textarea rows="2" value={example.input || ""} onChange={(e) => setLesson("examples", lessonForm.examples.map((item, i) => i === index ? { ...item, input: e.target.value } : item))} /></label>
              <label><span>Output ที่ได้</span><textarea rows="2" value={example.output || ""} onChange={(e) => setLesson("examples", lessonForm.examples.map((item, i) => i === index ? { ...item, output: e.target.value } : item))} /></label>
              <label><span>คำอธิบาย</span><textarea rows="3" value={example.note} onChange={(e) => setLesson("examples", lessonForm.examples.map((item, i) => i === index ? { ...item, note: e.target.value } : item))} /></label>
              <button type="button" className="btn danger" onClick={() => setLesson("examples", lessonForm.examples.filter((_, i) => i !== index))}>ลบ</button>
            </div>)}
            <button type="button" className="btn" onClick={() => setLesson("examples", [...lessonForm.examples, { title: "", code: "", input: "", output: "", note: "" }])}>+ เพิ่มตัวอย่าง</button>
          </fieldset>
          <label><span>ข้อแนะนำ</span><input value={lessonForm.tip} onChange={(e) => setLesson("tip", e.target.value)} /></label>
          <div className="adminSubmitRow"><button className="btn primary" disabled={busy}>บันทึกบทเรียน</button></div>
        </form>

        {needsMigration ? <div className="panel adminInfo">กำลังย้ายคำถามรูปแบบเก่าให้อัตโนมัติ กรุณากด Refresh อีกครั้ง</div> : <>
          <form id="questionForm" className="panel adminForm" onSubmit={saveQuestion}>
            <div className="adminFormHead"><div><span className="eyebrow">{q.id ? `EDIT Q${q.id}` : "NEW QUESTION"}</span><h1>{q.id ? `แก้ไขคำถามข้อ ${q.id}` : "เพิ่มคำถาม"}</h1></div>{q.id && <button type="button" className="btn" onClick={() => setQuestionForm(blankQuestion(q.stage))}>ยกเลิกการแก้ไข</button>}</div>
            <div className="adminFieldGrid">
              <label><span>ด่าน</span><select value={q.stage} onChange={(e) => setQ("stage", Number(e.target.value))}>{STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></label>
              <label><span>รูปแบบคำตอบ</span><select value={q.responseType} onChange={(e) => setQ("responseType", e.target.value)}>{RESPONSE_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}</select></label>
              <label><span>ทักษะ</span><input value={q.skill} onChange={(e) => setQ("skill", e.target.value)} placeholder="เช่น Loops" /></label>
              <label><span>EXP</span><input type="number" min="0" max="100" value={q.exp} onChange={(e) => setQ("exp", e.target.value)} /></label>
              <label><span>ลำดับข้อ</span><input type="number" min="1" value={q.order ?? ""} onChange={(e) => setQ("order", e.target.value === "" ? "" : Number(e.target.value))} placeholder="ตามเลขข้อ" /></label>
            </div>
            <label><span>โจทย์</span><textarea required rows="2" value={q.question} onChange={(e) => setQ("question", e.target.value)} /></label>
            <label><span>โค้ดประกอบ (ถ้ามี)</span><textarea className="adminCodeInput" rows="4" spellCheck="false" value={q.code} onChange={(e) => setQ("code", e.target.value)} /></label>

            {q.responseType === "choice" && <fieldset><legend>ตัวเลือก (เลือกวงกลมหน้าข้อที่ถูก)</legend>
              {q.choices.map((choice, index) => <label key={index} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="radio" style={{ width: "auto" }} name="answer" checked={Number(q.answer) === index} onChange={() => setQ("answer", index)} />
                <input value={choice} onChange={(e) => setQ("choices", q.choices.map((item, i) => i === index ? e.target.value : item))} placeholder={`ตัวเลือก ${index + 1}`} />
                {q.choices.length > 2 && <button type="button" className="btn danger" onClick={() => setQuestionForm((current) => ({ ...current, choices: current.choices.filter((_, i) => i !== index), answer: 0 }))}>ลบ</button>}
              </label>)}
              {q.choices.length < 6 && <button type="button" className="btn" onClick={() => setQ("choices", [...q.choices, ""])}>+ เพิ่มตัวเลือก</button>}
            </fieldset>}
            {(q.responseType === "fill_blank" || q.responseType === "output") && <fieldset><legend>เฉลย</legend>
              <label><span>{q.responseType === "output" ? "Output ที่ถูกต้อง" : "คำตอบที่ถูกต้อง"}</span>{q.responseType === "output"
                ? <textarea className="adminCodeInput" rows="3" value={q.answerText} onChange={(e) => setQ("answerText", e.target.value)} />
                : <input value={q.answerText} onChange={(e) => setQ("answerText", e.target.value)} placeholder="เช่น input" />}</label>
              <label><span>คำตอบอื่นที่ยอมรับ (1 บรรทัด = 1 คำตอบ)</span><textarea rows="2" value={q.acceptedText} onChange={(e) => setQ("acceptedText", e.target.value)} placeholder="เช่น input()" /></label>
            </fieldset>}
            {q.responseType === "code_order" && <label><span>โค้ดเรียงลำดับที่ถูก (1 บรรทัด = 1 ชิ้น ระบบจะสลับให้ผู้เล่นเอง)</span><textarea className="adminCodeInput" rows="5" spellCheck="false" value={q.orderText} onChange={(e) => setQ("orderText", e.target.value)} /></label>}
            {q.responseType === "matching" && <fieldset><legend>คู่ที่ถูกต้อง</legend>
              {q.matchPairs.map((pair, index) => <div className="adminFieldGrid" key={index}>
                <label><span>ซ้าย {index + 1}</span><input value={pair.left} onChange={(e) => setQ("matchPairs", q.matchPairs.map((item, i) => i === index ? { ...item, left: e.target.value } : item))} /></label>
                <label><span>ขวา {index + 1}</span><input value={pair.right} onChange={(e) => setQ("matchPairs", q.matchPairs.map((item, i) => i === index ? { ...item, right: e.target.value } : item))} /></label>
              </div>)}
              <div className="row">{q.matchPairs.length < 8 && <button type="button" className="btn" onClick={() => setQ("matchPairs", [...q.matchPairs, { left: "", right: "" }])}>+ เพิ่มคู่</button>}{q.matchPairs.length > 2 && <button type="button" className="btn danger" onClick={() => setQ("matchPairs", q.matchPairs.slice(0, -1))}>ลบคู่สุดท้าย</button>}</div>
            </fieldset>}

            <div className="adminFieldGrid">
              <label><span>คำใบ้</span><input value={q.hint} onChange={(e) => setQ("hint", e.target.value)} /></label>
              <label><span>ป้ายระดับ (ไม่ใส่ = ตามด่าน)</span><input value={q.difficulty} onChange={(e) => setQ("difficulty", e.target.value)} placeholder="พื้นฐาน / ประยุกต์ / ท้าทาย" /></label>
            </div>
            <label><span>คำอธิบายเฉลย (แสดงหลังตอบ)</span><textarea required rows="2" value={q.explanation} onChange={(e) => setQ("explanation", e.target.value)} /></label>
            {q.id && <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={q.active} onChange={(e) => setQ("active", e.target.checked)} /><span>เปิดใช้งาน</span></label>}
            <div className="adminSubmitRow"><button className="btn primary" disabled={busy}>{q.id ? "บันทึกคำถาม" : "เพิ่มคำถาม"}</button></div>
          </form>

          <section className="panel adminList">
            <div className="adminListHead"><div><span className="eyebrow">QUESTIONS</span><h2>คำถามในบทนี้ ({questions.filter((item) => item.active !== false).length} ข้อที่เปิดใช้)</h2></div><button className="btn" onClick={() => loadChapter(selected)}>↻ Refresh</button></div>
            {STAGES.map((stage) => {
              const list = questions.filter((item) => Number(item.stage) === stage.id);
              return <div key={stage.id}>
                <h3>{stage.label} · {list.filter((item) => item.active !== false).length} ข้อ</h3>
                {list.length === 0 ? <p>ยังไม่มีคำถาม</p> : <div className="adminMissionGrid">{list.map((item) => <article className="adminMissionCard" key={item.id} style={item.active === false ? { opacity: 0.5 } : undefined}>
                  <div><span className="eyebrow">Q{item.id} · {RESPONSE_TYPES.find((type) => type.id === (item.responseType || "choice"))?.label} · {item.skill}{item.active === false ? " · ซ่อนอยู่" : ""}</span><p>{item.question}</p></div>
                  <div className="row"><button className="btn" onClick={() => { setQuestionForm(questionToForm(item)); document.getElementById("questionForm")?.scrollIntoView({ behavior: "smooth" }); }}>Edit</button>{item.active !== false && <button className="btn gold" onClick={() => hideQuestion(item)}>ซ่อน</button>}<button className="btn danger" onClick={() => deleteQuestionPermanently(item)}>ลบถาวร</button></div>
                </article>)}</div>}
              </div>;
            })}
          </section>
        </>}
      </>}
    </section>
  </div></main>;
}

export default function AdminContentPage() {
  return <Suspense fallback={<main className="shell"><p>กำลังโหลด...</p></main>}><AdminContent /></Suspense>;
}
