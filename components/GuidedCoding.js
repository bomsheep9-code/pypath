"use client";

import { useEffect, useRef, useState } from "react";
import { getSecureGuidedLesson, checkSecureGuidedStep } from "@/lib/secure-progress";
import { needsStdin, StdinDialog } from "@/components/StdinDialog";

export default function GuidedCoding({ mission, ready, bootError, runCode, onUseCode, onBusy }) {
  const [lesson, setLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const [passedCount, setPassedCount] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [feedbackOk, setFeedbackOk] = useState(false);
  const [example, setExample] = useState("");
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState(null);
  const [stdin, setStdin] = useState("");
  const [askInput, setAskInput] = useState(false);
  const busyRef = useRef(false);
  const inputRef = useRef(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError("");
    setIndex(0); setPassedCount(0); setFeedback(""); setExample(""); setOutput(null);
    setStdin(""); setAskInput(false);
    getSecureGuidedLesson({ missionId: mission.id }).then(data => {
      if (active) { setLesson(data.lesson); setAnswers(data.lesson?.steps.map(() => "") || []); }
    }).catch(error => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mission.id, reload]);

  async function task(fn) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); onBusy(true);
    try { await fn(); } catch (error) { if (alive.current) { setFeedback(error.message); setFeedbackOk(false); } }
    finally { busyRef.current = false; if (alive.current) { setBusy(false); onBusy(false); } }
  }

  function runWritten(value) {
    return task(async () => {
      const result = await runCode(writtenCode, value);
      if (alive.current) setOutput(result);
    });
  }

  if (loading) return <section className="panel guidePanel" role="status">กำลังโหลดบทสอน...</section>;
  if (loadError) return <section className="panel guidePanel"><p role="alert">โหลดบทสอนไม่สำเร็จ: {loadError}</p><button className="btn" onClick={() => setReload(n => n + 1)}>ลองโหลดใหม่</button></section>;
  if (!lesson) return <section className="panel guidePanel"><h2>โจทย์นี้ยังไม่มีบทสอนทีละบรรทัด</h2><p>ทำในโหมดทำโจทย์เองได้เลย หรือเลือกโจทย์อื่นจากรายการด้านซ้าย</p></section>;

  const steps = lesson.steps;
  const step = steps[index];
  const complete = passedCount === steps.length;
  const writtenCode = answers.slice(0, passedCount).join("\n");

  // เลขบรรทัดนับต่อเนื่องข้ามขั้น ขั้นหนึ่งอาจมีมากกว่าหนึ่งบรรทัด
  const lockedLines = [];
  answers.slice(0, index).forEach((code, stepIndex) => {
    String(code).split("\n").forEach((line) => lockedLines.push({ stepIndex, line }));
  });
  const startLine = lockedLines.length + 1;

  function edit(value) {
    setAnswers(values => values.map((v, i) => (i === index ? value : v)));
    setFeedback(""); setFeedbackOk(false); setOutput(null);
    if (passedCount > index) setPassedCount(index);
  }

  function goTo(next) {
    setIndex(next);
    setFeedback(""); setFeedbackOk(false); setExample(""); setOutput(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function checkStep() {
    return task(async () => {
      const checked = await checkSecureGuidedStep({ missionId: mission.id, stepIndex: index, answers: answers.slice(0, index + 1) });
      if (!alive.current) return;
      setFeedback(checked.message);
      setFeedbackOk(Boolean(checked.passed));
      if (!checked.passed) return;
      const done = Math.max(passedCount, index + 1);
      setPassedCount(done);
      if (index < steps.length - 1) {
        setIndex(index + 1);
        setExample("");
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    });
  }

  return <section className="panel guidePanel">
    <div className="guideHeading">
      <div><span className="eyebrow">สอนเขียนทีละบรรทัด</span><h2>{mission.title}</h2></div>
      <b>{passedCount}/{steps.length} บรรทัด</b>
    </div>
    <progress className="guideProgress" aria-label="บรรทัดที่เขียนผ่านแล้ว" value={passedCount} max={steps.length} />

    <div className="guideWorkspace guideStacked">
      <div>
        <h3>ขั้นที่ {index + 1}: {step.title}</h3>
        <p className="guideExplanation">{step.explanation}</p>

        <div className="codeEditor" style={{ display: "block", padding: "12px 0", minHeight: "auto", height: "auto", overflow: "hidden", marginTop: 10 }}>
          {lockedLines.map((item, i) => (
            <button
              type="button"
              key={i}
              disabled={busy}
              onClick={() => goTo(item.stepIndex)}
              title="กดเพื่อกลับไปแก้บรรทัดนี้"
              style={{
                display: "flex", gap: 10, width: "100%", textAlign: "left", border: "none",
                background: "transparent", color: "inherit", font: "inherit", padding: "2px 12px", cursor: "pointer",
              }}
            >
              <span style={{ opacity: .45, minWidth: 22, textAlign: "right" }}>{i + 1}</span>
              <span style={{ opacity: .85, whiteSpace: "pre" }}>{item.line || " "}</span>
            </button>
          ))}

          <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "3px 12px 10px" }}>
            <span style={{ opacity: .45, minWidth: 22, textAlign: "right", paddingTop: 6 }}>{startLine}</span>
            <textarea
              id="guided-code"
              ref={inputRef}
              className="guideLineInput"
              aria-label={`โค้ดบรรทัดที่ ${startLine}`}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              rows={Math.max(1, (answers[index] || "").split("\n").length)}
              value={answers[index] || ""}
              disabled={busy}
              placeholder="พิมพ์บรรทัดนี้..."
              onChange={e => edit(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (answers[index]?.trim()) checkStep(); return; }
                if (e.key === "Tab" && !e.shiftKey) {
                  e.preventDefault();
                  const el = e.currentTarget; const start = el.selectionStart; const end = el.selectionEnd;
                  edit(el.value.slice(0, start) + "    " + el.value.slice(end));
                  requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = start + 4; });
                }
              }}
              style={{
                flex: 1, resize: "vertical", background: "transparent", border: "none", outline: "none",
                color: "inherit", font: "inherit", padding: "4px 0", minHeight: 28,
              }}
            />
          </div>
        </div>

        <p className="guideCaption">พิมพ์เฉพาะบรรทัดนี้ แล้วกด Enter หรือปุ่มตรวจ · Shift+Enter ขึ้นบรรทัดใหม่ในขั้นเดียวกัน · Tab เยื้อง 4 ช่อง · กดบรรทัดด้านบนเพื่อกลับไปแก้</p>

        <div className="editorActions">
          <button className="btn primary" disabled={busy || !answers[index]?.trim()} onClick={checkStep}>
            {busy ? "กำลังตรวจ..." : "ตรวจบรรทัดนี้"}
          </button>
          <button className="btn" disabled={busy || index === 0} onClick={() => goTo(index - 1)}>← บรรทัดก่อนหน้า</button>
          {index < steps.length - 1 && <button className="btn" disabled={busy || passedCount <= index} onClick={() => goTo(index + 1)}>บรรทัดถัดไป →</button>}
          <button className="btn" disabled={busy} onClick={() => task(async () => {
            const data = await checkSecureGuidedStep({ missionId: mission.id, stepIndex: index, showExample: true });
            if (alive.current) setExample(data.example);
          })}>ดูเฉลยบรรทัดนี้</button>
        </div>

        {example && <div className="hintBox"><b>บรรทัดนี้ต้องเป็น</b><pre className="guideCode">{example}</pre></div>}
        {feedback && <p role="status" className={`answerFeedback ${feedbackOk ? "correctFeedback" : "wrongFeedback"}`}>{feedback}</p>}
      </div>

      <aside className="guidePreview">
        <b>โจทย์ที่ต้องทำให้ครบ</b><p>{mission.prompt}</p>
        <button className="btn" disabled={busy || !ready || !passedCount} onClick={() => {
          if (needsStdin(writtenCode)) { setAskInput(true); return; }
          runWritten("");
        }}>รันโค้ดที่เขียนไว้</button>
        {askInput && <StdinDialog code={writtenCode} value={stdin} onChange={setStdin} onCancel={() => setAskInput(false)} onRun={() => { setAskInput(false); runWritten(stdin); }} />}
        {!ready && <p role="status">{bootError || "กำลังโหลด Python สำหรับทดลองรัน..."}</p>}
        {output && <div aria-live="polite"><b>ผลรันจริง</b><pre className="guideCode">{output.error || output.stderr || output.stdout || "ยังไม่มี Output — บรรทัดที่เขียนอาจยังไม่มี print"}</pre></div>}
      </aside>
    </div>

    {complete && <div className="hintBox">
      <h3>เขียนครบทุกบรรทัดแล้ว</h3>
      <p>นำโค้ดไปส่งตรวจตามโจทย์ในโหมดทำโจทย์เอง ได้ EXP เมื่อผ่านครั้งแรก</p>
      <button className="btn primary" disabled={busy} onClick={() => onUseCode(answers.join("\n"))}>นำโค้ดไปทำ Challenge →</button>
    </div>}

    <p className="guideCaption">โหมดนี้ตรวจว่าพิมพ์ตรงตามบทฝึกไหม ถ้าอยากเขียนวิธีอื่นให้ไปโหมดทำโจทย์เอง</p>
  </section>;
}
