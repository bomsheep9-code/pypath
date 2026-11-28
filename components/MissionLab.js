"use client";

import MissionReview from "@/components/MissionReview";
import DebugTestRunner from "@/components/DebugTestRunner";
import { debugTargetsForMission, evaluateFixedDebugGoal, verifyDebugSampleRuns } from "@/lib/debug-test-utils";
import { getDebugInputNotice } from "@/lib/debug-input-notice";
import CodeEditor from "@/components/CodeEditor";

import Link from "next/link";
import GuidedCoding from "@/components/GuidedCoding";
import ButtonIcon from "@/components/ButtonIcon";
import { countStdin, needsStdin, StdinDialog } from "@/components/StdinDialog";
import { useEffect, useMemo, useState } from "react";
import { usePythonRunner } from "@/hooks/usePythonRunner";
import { ensureAuthenticated } from "@/lib/firebase";
import {
  officialOf,
  refreshOfficialProgress,
  getSecureMissions,
  saveOfficialToLocal,
  startSecureMissionAttempt,
  submitSecureMissionAttempt,
  revealSecureMissionSolution,
} from "@/lib/secure-progress";
import { missionLockReason, missionUnlocked } from "@/lib/unlock-rules";

export default function MissionLab({ kind = "code", title, icon, description, missions = [], initialChapter = 0 }) {
  const { ready, bootError, runCode, restart } = usePythonRunner();

  const [mode, setMode] = useState("practice");
  const [profile, setProfile] = useState({});
  const [missionList, setMissionList] = useState(missions);
  const [selectedId, setSelectedId] = useState("");
  const [code, setCode] = useState("");
  const [openHints, setOpenHints] = useState([]);
  const [preview, setPreview] = useState(null);
  const [officialResult, setOfficialResult] = useState(null);
  const [debugGradeResults, setDebugGradeResults] = useState([]);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState("info");
  const [loadState, setLoadState] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [stdin, setStdin] = useState("");
  const [askInput, setAskInput] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [solutionReveal, setSolutionReveal] = useState(null);
  const [solutionBusy, setSolutionBusy] = useState(false);
  const [solutionCopyStatus, setSolutionCopyStatus] = useState("");

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    setLoadError("");
    ensureAuthenticated().then((user) => {
      if (!active) return;
      if (!user) { window.location.href = "/login"; return; }

      return Promise.all([
        refreshOfficialProgress(),
        getSecureMissions({ kind }),
        user.getIdTokenResult().then((token) => token.claims.admin === true).catch(() => false),
      ]).then(([loaded, bank, admin]) => {
        if (!active) return;
        setProfile(loaded);
        setIsAdmin(admin);
        const loadedMissions = Array.isArray(bank?.missions) ? bank.missions : [];
        setMissionList(loadedMissions);
        setLoadState(loadedMissions.length ? "ready" : "empty");
        const loadedOfficial = officialOf(loaded);
        const open = (mission) => missionUnlocked(loadedOfficial, mission, kind, loadedMissions, admin);
        const inChapter = (mission) => !initialChapter || mission.chapterId === Number(initialChapter);
        const done = loadedOfficial[completedFieldOf(kind)] || [];
        // เลือกโจทย์ข้อแรกในบทที่เปิดแล้วและยังไม่ผ่าน ถ้าไม่มีให้เลือกข้อแรกของบท
        const preferred = loadedMissions.find((mission) => inChapter(mission) && open(mission) && !done.includes(mission.id))
          || loadedMissions.find((mission) => inChapter(mission))
          || loadedMissions.find(open)
          || loadedMissions[0];
        if (preferred) setSelectedId(preferred.id);
      });
    }).catch((error) => {
      if (!active) return;
      setLoadState("error");
      setLoadError(error?.message || "ไม่สามารถติดต่อระบบได้");
    });
    return () => { active = false; };
  }, [initialChapter, kind]);

  const mission = useMemo(() => missionList.find((item) => item.id === selectedId) || missionList[0], [missionList, selectedId]);
  const debugGoals = useMemo(() => kind === "debug" ? debugTargetsForMission(mission) : [], [kind, mission]);

  useEffect(() => {
    if (!mission) return;
    setCode(starterCodeOf(kind, mission));
    setPreview(null);
    setOpenHints([]);
    setOfficialResult(null);
    setDebugGradeResults([]);
    setMessage("");
    setMessageTone("info");
    setStdin("");
    setAskInput(false);
    setSolutionOpen(false);
    setSolutionReveal(null);
    setSolutionCopyStatus("");
  }, [mission?.id]);

  // ผลลองรันเทียบกับ Output เป้าหมายคงที่ของโจทย์ ไม่ขึ้นกับ Input ที่กรอก
  const fixedDebugGoal = kind === "debug" ? debugGoals[0] : null;
  const debugComparison = kind === "debug" && preview
    ? evaluateFixedDebugGoal(preview, debugGoals)
    : null;
  const showDebugInput = kind === "debug" && (
    needsStdin(code) || needsStdin(starterCodeOf(kind, mission)) || debugGoals.some((goal) => goal.input !== "")
  );

  const official = officialOf(profile);
  const completedField = completedFieldOf(kind);
  const completed = official[completedField];
  const allPassed = Boolean(officialResult?.allPassed);
  const debugInputNotice = kind === "debug" ? getDebugInputNotice({ codePassed: allPassed, preview, comparison: debugComparison }) : null;
  const missionCleared = Boolean(officialResult && !officialResult.sample && allPassed);
  const nextMission = missionList.find((item) => item.chapterId === mission?.chapterId && !completed.includes(item.id));
  const revealedField = kind === "debug" ? "revealedDebugSolutions" : kind === "final" ? "revealedFinalSolutions" : "revealedCodeSolutions";
  const solutionPenalty = Number(mission?.completionScore ?? 300);
  const solutionAlreadyUsed = Array.isArray(official[revealedField]) && official[revealedField].includes(mission?.id);

  async function revealSolution() {
    if (!mission || solutionBusy) return;
    setSolutionBusy(true);
    setSolutionCopyStatus("");
    try {
      const result = await revealSecureMissionSolution({ kind, missionId: mission.id });
      setSolutionReveal(result);
      if (result?.official) setProfile(saveOfficialToLocal(result.official));
    } catch (error) {
      setSolutionCopyStatus(error.message || "เปิดเฉลยไม่สำเร็จ");
    } finally {
      setSolutionBusy(false);
    }
  }

  async function copySolutionCode() {
    const source = String(solutionReveal?.solution || "");
    if (!source) return;
    try {
      await navigator.clipboard.writeText(source);
      setSolutionCopyStatus("คัดลอกโค้ดแล้ว นำไปวางใน Editor เพื่อทดลองรันได้เลย");
    } catch {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = source;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
        setSolutionCopyStatus("คัดลอกโค้ดแล้ว นำไปวางใน Editor เพื่อทดลองรันได้เลย");
      } catch {
        setSolutionCopyStatus("คัดลอกอัตโนมัติไม่สำเร็จ กรุณาเลือกโค้ดแล้วกด Ctrl+C");
      }
    }
  }

  async function submitToAi() {
    if (!mission || running || !code.trim()) return;
    setRunning(true);
    setOfficialResult(null);
    setDebugGradeResults([]);
    setMessage(kind === "debug" ? "กำลังตรวจผลรันด้วย Input ของโจทย์..." : "กำลังตรวจคำตอบ...");
    setMessageTone("pending");
    try {
      if (kind === "debug") {
        if (!ready) {
          setMessage("Python ยังไม่พร้อม กรุณาโหลด Python ให้สำเร็จก่อนตรวจคำตอบ");
          setMessageTone("warning");
          return;
        }
        const check = await verifyDebugSampleRuns(debugGoals, code, runCode);
        setDebugGradeResults(check.results || []);
        if (check.status !== "pass") {
          const example = Number.isInteger(check.index) ? `ที่ ${check.index + 1}` : "";
          const detail = check.status === "missing"
            ? "ยังไม่มี Input/Output เป้าหมายของโจทย์นี้ จึงตรวจคะแนนไม่ได้"
            : check.status === "error"
              ? `การตรวจด้วย Input ตัวอย่าง${example} รันไม่สำเร็จ กรุณาตรวจข้อผิดพลาดด้านบนแล้วแก้โค้ด`
              : `ยังไม่ผ่านการตรวจด้วย Input ตัวอย่าง${example}: Output ที่โค้ดได้ไม่ตรงกับเป้าหมาย ดูค่าที่ใช้ทดสอบและผลเปรียบเทียบในกล่อง “ผลลัพธ์ที่ต้องได้” ด้านบน`;
          setMessage(detail);
          setMessageTone("warning");
          return;
        }
        setMessage("ผลรันตรงกับกรณีตัวอย่างแล้ว กำลังตรวจโครงสร้างโค้ดเพิ่มเติม...");
      }
      const attempt = await startSecureMissionAttempt({ kind, missionId: mission.id });
      const verified = await submitSecureMissionAttempt({ attemptId: attempt.attemptId, code });
      setOfficialResult(verified);
      setProfile(saveOfficialToLocal(verified.official));
      setMessage(submissionMessage(kind, verified));
      setMessageTone(verified.allPassed ? "success" : "warning");
    } catch (error) {
      setMessage(error?.message || "ตรวจคำตอบไม่สำเร็จ กรุณาลองใหม่");
      setMessageTone("error");
    }
    finally { setRunning(false); }
  }

  async function runPreview(input) {
    if (!mission || !ready || running) return;
    setRunning(true);
    setPreview(null);
    try { setPreview(await runCode(code, input)); }
    catch (error) { setPreview({ error: error.message }); }
    finally { setRunning(false); }
  }

  function changeCode(nextCode) {
    setCode(nextCode);
    setPreview(null);
    setOfficialResult(null);
    setDebugGradeResults([]);
    setMessage("");
    setMessageTone("info");
  }


  function changeDebugInput(input) {
    setStdin(input);
    setPreview(null);
  }

  // ทดลองรันในเครื่อง ส่วนปุ่มตรวจคำตอบจะส่ง Source Code ไปเซิร์ฟเวอร์
  function runAndCheck() {
    if (!mission || !ready || running) return;
    if (needsStdin(code)) { setAskInput(true); return; }
    runPreview("");
  }

  if (loadState !== "ready" || !mission) {
    const loading = loadState === "loading";
    const heading = loading ? "กำลังเตรียมโจทย์" : loadState === "empty" ? "ยังไม่มีโจทย์ให้ฝึก" : "โหลดโจทย์ไม่สำเร็จ";
    const explanation = loading
      ? "กำลังโหลดบทเรียนและตรวจสอบความคืบหน้าของคุณ"
      : loadState === "empty" ? "ยังไม่มีโจทย์ที่เปิดใช้งานสำหรับหมวดนี้ กรุณาติดต่อผู้ดูแล" : loadError;
    return <main className="shell"><div className="frame"><section className="content">
      <div className="panel missionLoadState" role={loading ? "status" : "alert"} aria-live="polite">
        <span className="eyebrow">{title}</span>
        <h1>{heading}</h1><p>{explanation}</p>
        <div className="missionLoadActions">
          {!loading && <button type="button" className="btn primary" onClick={() => window.location.reload()}><ButtonIcon name="refresh" /> ลองโหลดใหม่</button>}
          <Link className="btn" href="/"><ButtonIcon name="home" /> กลับหน้าหลัก</Link>
        </div>
      </div>
    </section></div></main>;
  }
  const unlocked = missionUnlocked(official, mission, kind, missionList, isAdmin);
  const lockedText = missionLockReason(official, mission, kind, missionList);

  return <main className="shell"><div className="frame">
    <header className="pageToolbar missionPageToolbar"><div className="pageTitle"><ButtonIcon name={kind === "debug" ? "bug" : kind === "final" ? "crown" : "code"} className="brandIcon" /> {title}</div><div className="stats"><button type="button" className="btn backNavButton" onClick={() => { if (window.history.length > 1) window.history.back(); else window.location.assign("/chapter"); }} data-tooltip="กลับไปหน้าก่อนหน้า"><ButtonIcon name="back" /> ย้อนกลับ</button><Link className="btn" href="/"><ButtonIcon name="home" /> หน้าหลัก</Link></div></header>
    <section className="content labLayout">
      <aside className="panel missionList">
        <span className="eyebrow">แบบฝึกหัด</span><h2>{title}</h2><p>{description}</p>{isAdmin && <p className="adminBypassNote">Admin: ปลดล็อกทุกโจทย์</p>}
        <div className="missionButtons">{missionList.map((item) => {
          const ok = missionUnlocked(official, item, kind, missionList, isAdmin);
          const done = completed.includes(item.id);
          return <button key={item.id} disabled={!ok || running} title={ok ? "" : missionLockReason(official, item, kind, missionList)} onClick={() => setSelectedId(item.id)} className={`missionSelect ${selectedId === item.id ? "active" : ""} ${ok ? "" : "lockedMission"}`}>
            <b>{done ? "✓ " : ok ? "" : "🔒 "}บทที่ {item.chapterId} · {item.title}</b><span>{item.skill} · +{item.exp} EXP</span>
          </button>;
        })}</div>
      </aside>

      <div className="labMain">
        {!unlocked ? <div className="panel emptyState"><h2>โจทย์นี้ยังไม่ปลดล็อก</h2><p>{lockedText}</p><Link className="btn primary" href="/chapter"><ButtonIcon name="book" /> ไปหน้าเส้นทางการเรียน</Link></div> : <>
          <div className="panel missionBrief"><div><span className="eyebrow">บทที่ {mission.chapterId} · {mission.difficulty}</span><h1>{mission.title}</h1><p className="missionPrompt">{mission.prompt}</p><p className="uxMissionGuide">{kind === "debug" ? "ดู Output เป้าหมาย → แก้ Bug → ใส่ Input เอง → ลองรันเทียบเป้าหมาย → ตรวจคำตอบ" : "ทำตามลำดับ: อ่านโจทย์ → เขียนโค้ด → ลองรัน → ตรวจคำตอบ"}</p></div><div className="missionReward"><b>+{mission.exp}</b><span>EXP เมื่อผ่านครั้งแรก</span></div></div>
          {kind === "code" && <>
            <div className="guideMode" role="group" aria-label="รูปแบบฝึกเขียน"><button className={`btn guideLearnButton ${mode === "guided" ? "primary active" : ""}`} aria-pressed={mode === "guided"} disabled={running} onClick={() => setMode("guided")} data-tooltip="โหมดสอนเป็นขั้นตอน เหมาะสำหรับผู้เริ่มต้น"><ButtonIcon name="book" /> เรียนเขียนทีละบรรทัด</button><button className={`btn guidePracticeButton ${mode === "practice" ? "primary active" : ""}`} aria-pressed={mode === "practice"} disabled={running} onClick={() => setMode("practice")} data-tooltip="โหมดทำโจทย์เองเหมือนลงสนามจริง"><ButtonIcon name="code" /> ทำโจทย์เอง</button></div>
            <div hidden={mode !== "guided"}><GuidedCoding key={mission.id} mission={mission} ready={ready} bootError={bootError} runCode={runCode} onBusy={setRunning} onUseCode={(source) => { setCode(source); setOfficialResult(null); setMessage(""); setMessageTone("info"); setMode("practice"); }} /></div>
          </>}
          <div hidden={kind === "code" && mode !== "practice"}>
          <div className={`editorGrid ${kind === "debug" ? "debugEditorGrid" : ""}`}>
            <div className="panel">
              <CodeEditor spellCheck="false" aria-label="Python Editor" placeholder={kind === "debug" ? undefined : "# เขียนโค้ด Python ของคุณที่นี่"} disabled={running} value={code} onChange={(event) => changeCode(event.target.value)} />
              {kind === "debug" && <div className="debugManualInputArea">
                {showDebugInput ? <>
                  <label className="debugManualInputLabel" htmlFor="debug-manual-stdin">Input สำหรับลองรันเอง</label>
                  <textarea
                    id="debug-manual-stdin"
                    className="debugManualInput"
                    rows={Math.min(6, Math.max(2, countStdin(code)))}
                    spellCheck={false}
                    value={stdin}
                    disabled={running}
                    onChange={(event) => changeDebugInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                        event.preventDefault();
                        if (!running && ready && code.trim()) runPreview(stdin);
                      }
                    }}
                    placeholder="พิมพ์ Input ที่ต้องการทดลอง (หนึ่งค่าต่อบรรทัด)"
                  />
                  <small>กรอก Input ได้เองและลองค่าใหม่ได้เรื่อย ๆ · ถ้าโค้ดใช้ input() หลายครั้ง ให้ใส่ค่าคนละบรรทัด · Ctrl+Enter เพื่อลองรัน</small>
                </> : <p className="debugInputNotNeeded">โจทย์นี้ไม่มี input() สามารถกดลองรันได้เลย</p>}
              </div>}
              <p className="uxEditorGuide">{kind === "debug" ? "ลองรัน: นำ Output จาก Input ที่คุณกรอกมาเทียบกับเป้าหมายคงที่ · ตรวจคะแนน: ตรวจโค้ดกับกรณีทดสอบของโจทย์อีกครั้ง" : "ขั้นที่ 1 · ลองรันดูผลลัพธ์ก่อน แล้วจึงส่งตรวจเพื่อรับผลและคะแนน"}</p>
              <div className="editorActions" role="group" aria-label="คำสั่งสำหรับเขียนและตรวจโค้ด">
                {kind === "debug" ? (
                  <button type="button" className="btn uxPreviewButton" disabled={running || !ready || !code.trim()} onClick={() => runPreview(stdin)} title="ทดลองรัน Python ด้วย Input ที่กรอก (ยังไม่คิดคะแนน)">
                    <ButtonIcon name="run" /> {running ? "กำลังทำงาน..." : "1. ลองรันโค้ด"}
                  </button>
                ) : (
                  <button type="button" className="btn uxPreviewButton" disabled={running || !ready || !code.trim()} onClick={runAndCheck} title="ทดลองรันบนเบราว์เซอร์ ยังไม่ให้คะแนน">
                    <ButtonIcon name="run" /> {running ? "กำลังทำงาน..." : "1. ลองรันโค้ด"}
                  </button>
                )}
                <button type="button" className="btn primary uxSubmitButton" disabled={running || !code.trim()} onClick={submitToAi} title="ส่งให้ระบบตรวจคำตอบและบันทึกคะแนน">
                  <ButtonIcon name="target" /> {running ? "กำลังทำงาน..." : kind === "debug" ? "2. ตรวจคำตอบเพื่อรับคะแนน" : "2. ตรวจคำตอบ"}
                </button>
                <button className="btn" disabled={running} onClick={() => {
                  changeCode(starterCodeOf(kind, mission));
                  setStdin("");
                }}>
                  <ButtonIcon name="refresh" /> เริ่มใหม่
                </button>
                <button className="btn solutionRevealButton" disabled={running} onClick={() => {
                  setSolutionReveal(null);
                  setSolutionCopyStatus("");
                  setSolutionOpen(true);
                }} data-tooltip="เปิดเฉลยโค้ดเต็มของข้อนี้ โดยจะเสียสิทธิ์คะแนน Challenge ของข้อนี้ แต่ยังได้ EXP ตามปกติ">
                  <ButtonIcon name="lightbulb" /> {solutionAlreadyUsed ? "ดูเฉลยอีกครั้ง" : "ดูเฉลยข้อนี้"}
                </button>
              </div>
              {askInput && kind !== "debug" && <StdinDialog
                grading={false}
                code={code}
                value={stdin}
                onChange={setStdin}
                onCancel={() => setAskInput(false)}
                onRun={() => { setAskInput(false); runPreview(stdin); }}
              />}
              {preview && <div className="hintBox uxPreviewResult" role="status" aria-live="polite">
                <b>Output จากการลองรัน · ยังไม่ใช่คะแนน</b>
                <pre className="guideCode">{preview.error || preview.stderr || preview.stdout || "(ไม่มี Output)"}</pre>
                {kind === "debug" && fixedDebugGoal && <div className="debugTrialTarget">
                  <span>Output เป้าหมายของโจทย์ (คงที่)</span>
                  <pre>{fixedDebugGoal.expected}</pre>
                </div>}
                <small>{kind !== "debug"
                  ? "ถ้าผลตรงกับโจทย์แล้ว กด “ตรวจคำตอบ” เพื่อรับผลตรวจอย่างเป็นทางการ"
                  : debugComparison?.status === "pass"
                    ? "✓ Output ตรงกับเป้าหมายแล้ว (ยังไม่ยืนยันว่าโค้ดถูกต้อง และยังไม่ได้ EXP)"
                    : debugComparison?.status === "fail"
                      ? (debugInputNotice ? "โค้ดถูกต้องแล้ว แต่ Input ที่ลองรันยังไม่ทำให้ได้ Output เป้าหมาย ลองเปลี่ยน Input แล้วรันใหม่" : "✕ Output ยังไม่ตรงกับเป้าหมาย ลองแก้โค้ดหรือเปลี่ยน Input แล้วรันใหม่")
                      : debugComparison?.status === "error"
                        ? "รันโค้ดไม่สำเร็จ กรุณาตรวจข้อผิดพลาดแล้วลองใหม่"
                        : "โจทย์นี้ยังไม่มี Output เป้าหมาย จึงแสดงได้เฉพาะผลรัน"}</small>
              </div>}
              {bootError && <div className="answerFeedback wrongFeedback" role="alert">
                <b>ไม่สามารถเริ่ม Python ได้</b><p>{bootError}</p>
                <small>ครั้งแรกต้องใช้อินเทอร์เน็ตเพื่อโหลด Python (Pyodide)</small>
                <div className="runRestartAction"><button type="button" className="btn" onClick={restart} disabled={running}><ButtonIcon name="refresh" /> ลองโหลด Python ใหม่</button></div>
              </div>}
            </div>
            {kind !== "debug" && <OfficialReviewPanel kind={kind} mission={mission} officialResult={officialResult} allPassed={allPassed} inputNotice={debugInputNotice} />}
            {kind === "debug" && <div className="debugSidePanels">
              <DebugTestRunner key={mission.id} goals={debugGoals} results={debugGradeResults} />
              <OfficialReviewPanel kind={kind} mission={mission} officialResult={officialResult} allPassed={allPassed} inputNotice={debugInputNotice} />
            </div>}
          </div>
          {kind !== "final" && <div className="panel hintLadder"><div className="hintTitle"><b>คำใบ้</b><span>เปิดดูเมื่อคิดไม่ออกได้</span></div><div className="row">{(mission.hints || []).map((hint, index) => <button key={index} className="btn" aria-expanded={openHints.includes(index)} aria-controls={`mission-hint-${index}`} onClick={() => setOpenHints(current => current.includes(index) ? current.filter(item => item !== index) : [...current, index])}><ButtonIcon name="lightbulb" /> {openHints.includes(index) ? "ซ่อน" : "เปิด"} Hint {index + 1}</button>)}</div>{(mission.hints || []).map((hint, index) => openHints.includes(index) && <div id={`mission-hint-${index}`} className="hintBox" key={index}><b>คำใบ้ {index + 1}:</b> {hint}</div>)}</div>}
          {message && <div role={messageTone === "error" ? "alert" : "status"} aria-live="polite" className={`answerFeedback labStatusMessage ${kind === "final" && messageTone === "warning" ? "wrongFeedback" : messageTone === "success" ? "correctFeedback" : messageTone === "pending" ? "labMessagePending" : messageTone === "warning" ? "labMessageWarning" : "wrongFeedback"}`}>
            {messageTone === "pending" && <span className="labBusyDot" aria-hidden="true" />}{message}
          </div>}
          {missionCleared && !officialResult.chapterStepComplete && nextMission && <div className="panel missionNextStep"><div><span className="eyebrow">MISSION CLEARED</span><h2>ฝึกต่อ: {nextMission.title}</h2></div><div className="missionNextActions"><button className="btn primary" onClick={() => setSelectedId(nextMission.id)}><ButtonIcon name="target" /> ทำโจทย์ถัดไป →</button><Link className="btn" href="/chapter"><ButtonIcon name="book" /> กลับสู่บทเรียน</Link></div></div>}
          {missionCleared && officialResult.chapterStepComplete && <div className="panel missionNextStep"><div><span className="eyebrow">CHAPTER STEP COMPLETE</span><h2>{kind === "code" ? "ต่อด้วย Debug Mission" : kind === "debug" ? "ต่อด้วย Final Chapter Challenge" : officialResult.nextChapterId ? `ต่อด้วย Chapter ${officialResult.nextChapterId}` : "เรียนครบทุกบทแล้ว"}</h2><p>{kind === "code" ? "Code Challenge ครบแล้ว ไปฝึกค้นหาและแก้ Bug ต่อ" : kind === "debug" ? "Debug ครบแล้ว ไปทำโจทย์สรุปท้ายบทต่อ" : officialResult.nextChapterId ? "ผ่านทดสอบท้ายบทแล้ว เลือกเรียนบทถัดไปหรือบทอื่นได้" : "กลับไปเลือกบทเรียนเพื่อทบทวนเนื้อหาที่สนใจได้"}</p></div><div className="missionNextActions">{kind === "code" ? <Link className="btn primary" href={`/debug?chapter=${mission.chapterId}`}><ButtonIcon name="bug" /> ไปฝึก Debug →</Link> : kind === "debug" ? <Link className="btn primary" href={`/final-chapter?chapter=${mission.chapterId}`}><ButtonIcon name="target" /> ไปทดสอบท้ายบท →</Link> : officialResult.nextChapterId ? <Link className="btn primary" href={`/lesson?chapter=${officialResult.nextChapterId}`}><ButtonIcon name="book" /> ไปบทที่ {officialResult.nextChapterId} →</Link> : <Link className="btn primary" href="/chapter"><ButtonIcon name="book" /> เลือกบทเรียน →</Link>}<Link className="btn" href="/chapter"><ButtonIcon name="book" /> กลับสู่บทเรียน</Link></div></div>}
          {officialResult && !officialResult.sample && !allPassed && kind === "final" && <div className="panel missionNextStep"><div><span className="eyebrow">FINAL CHAPTER CHALLENGE NOT PASSED</span><h2>กลับไปทบทวนข้อที่ผิด</h2><p>ทบทวนข้อที่เคยผิดแล้วกลับมาลอง Final Chapter Challenge อีกครั้ง</p></div><Link className="btn primary" href={`/review?chapter=${mission.chapterId}`}><ButtonIcon name="notebook" /> MISTAKE NOTEBOOK →</Link></div>}
          </div>
        </>}
      </div>
    </section>
    {solutionOpen && <div className="solutionOverlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !solutionBusy) setSolutionOpen(false); }}>
      <section className="solutionModal" role="dialog" aria-modal="true" aria-labelledby="solution-dialog-title">
        <div className="solutionModalHeader">
          <div><span className="eyebrow">MISSION SOLUTION</span><h2 id="solution-dialog-title">{solutionReveal ? "เฉลยโค้ดข้อนี้" : "ยืนยันการดูเฉลย"}</h2></div>
          <button type="button" className="iconClose" disabled={solutionBusy} onClick={() => setSolutionOpen(false)} aria-label="ปิดหน้าต่างเฉลย">×</button>
        </div>
        {!solutionReveal ? <>
          <div className="solutionWarning">
            <b>⚠ การเปิดเฉลยมีผลต่อคะแนน</b>
            <p>{solutionAlreadyUsed ? "ข้อนี้เคยเปิดเฉลยแล้ว คุณสามารถเปิดดูซ้ำได้โดยไม่ถูกหักคะแนนซ้ำ" : completed.includes(mission.id) ? `หากยืนยัน ระบบจะหักคะแนน Challenge ของข้อนี้ ${solutionPenalty} คะแนนหนึ่งครั้ง แต่ EXP ที่ได้รับแล้วจะไม่ถูกหัก` : `หากยืนยัน คะแนน Challenge ของข้อนี้ ${solutionPenalty} คะแนนจะถูกตัดสิทธิ์ เมื่อทำผ่านจะยังได้รับ EXP ตามปกติ`}</p>
            <small>เฉลยเป็นโค้ดเต็ม สามารถคัดลอกไปทดลองรันได้ ระบบจะหักคะแนนเดิมเมื่อมีหลักฐานคะแนนรายข้อเท่านั้น เพื่อไม่ให้หักคะแนนของโจทย์อื่น</small>
          </div>
          {solutionCopyStatus && <p className="solutionStatus bad">{solutionCopyStatus}</p>}
          <div className="solutionActions">
            <button type="button" className="btn" disabled={solutionBusy} onClick={() => setSolutionOpen(false)}>ยกเลิก</button>
            <button type="button" className="btn solutionConfirmButton" disabled={solutionBusy} onClick={revealSolution}>{solutionBusy ? "กำลังเปิดเฉลย..." : solutionAlreadyUsed ? "เปิดเฉลยอีกครั้ง" : "ยืนยันและดูเฉลย"}</button>
          </div>
        </> : <>
          <div className="solutionPenaltyNote"><b>{solutionReveal.alreadyRevealed ? "เปิดเฉลยเดิม — ไม่หักคะแนนซ้ำ" : solutionReveal.scoreRule}</b>{solutionReveal.deductedNow > 0 && <span>หักคะแนนแล้ว {solutionReveal.deductedNow} คะแนน</span>}</div>
          <textarea className="solutionCodeBox" readOnly spellCheck="false" value={solutionReveal.solution || ""} aria-label="เฉลยโค้ดแบบเต็ม" />
          {solutionCopyStatus && <p className="solutionStatus good">{solutionCopyStatus}</p>}
          <div className="solutionActions">
            <button type="button" className="btn solutionCopyButton" onClick={copySolutionCode}><ButtonIcon name="code" /> คัดลอกโค้ดทั้งหมด</button>
            <button type="button" className="btn" onClick={() => setSolutionOpen(false)}>ปิด</button>
          </div>
        </>}
      </section>
    </div>}
  </div></main>;
}

function submissionMessage(kind, result) {
  if (kind === "final") return result.allPassed ? "ถูก" : "ผิด";
  if (!result.allPassed) return "ยังไม่ผ่าน ลองอ่านคำใบ้แล้วแก้โค้ดก่อนส่งใหม่";
  if (!result.firstCompletion) return "ผ่านโจทย์แล้ว · โจทย์นี้เคยรับรางวัลไปแล้ว";
  if (result.scoreForfeitedBySolution) {
    return `ผ่านโจทย์แล้ว! +${result.expGain} EXP · คะแนน Challenge ข้อนี้ถูกตัดสิทธิ์เพราะเปิดเฉลย`;
  }
  return `ผ่านโจทย์แล้ว! +${result.expGain} EXP · +${result.scoreGain} คะแนน`;
}

function starterCodeOf(kind, mission) {
  if (kind === "debug") return mission?.starterCode || "";
  return "";
}

function completedFieldOf(kind) {
  return kind === "debug" ? "completedDebugMissions" : kind === "final" ? "completedFinalMissions" : "completedCodeMissions";
}

function OfficialReviewPanel({ kind, mission, officialResult, allPassed, inputNotice = null }) {
  return (
    <div className={`panel testPanel ${kind === "debug" ? "debugOfficialPanel" : ""}`} aria-live="polite">
      <b>ผลการตรวจ AI </b>
      <p>{kind === "final"
        ? "โหมดสอบ: ระบบแจ้งผลถูกหรือผิดโดยไม่ให้คำใบ้ระหว่างตรวจ หากต้องการศึกษาโค้ดตัวอย่างสามารถกด ‘ดูเฉลยข้อนี้’ ได้ แต่จะเสียสิทธิ์คะแนน Challenge ของข้อนี้"
        : "ระบบจะตรวจคำตอบและให้คำใบ้เฉพาะจุดที่ผิด เพื่อให้ลองแก้ด้วยตนเอง"}</p>
      {mission.gradingCriteria && <div className="hintBox"><b>เกณฑ์เพิ่มเติม</b><p>{mission.gradingCriteria}</p></div>}
      {!officialResult?.aiReview
        ? <p>เมื่อพร้อมแล้วกด “ตรวจคำตอบ” เพื่อส่งให้ AI ตรวจสอบ</p>
        : <MissionReview exam={kind === "final"} review={officialResult.aiReview} passed={allPassed} inputNotice={inputNotice}
            explanation={mission.objective || mission.gradingCriteria || "โค้ดทำตามเงื่อนไขของโจทย์ครบถ้วน และใช้โครงสร้างที่โจทย์กำหนดได้ถูกต้อง"} />}
      {kind === "debug" && officialResult && <p className="debugOfficialScopeNotice">{inputNotice ? "ผลตรวจโค้ดผ่านกรณีทดสอบของโจทย์แล้ว แต่ผลลองรันด้วย Input ที่คุณกรอกยังไม่ผ่านเป้าหมาย ทั้งสองผลเป็นคนละส่วนกัน" : "ผลตรวจโค้ดนี้อ้างอิง Input/Output ตัวอย่างของโจทย์และการประเมิน Source Code ไม่ใช่ผลจาก Input ที่คุณทดลองเอง"}</p>}
      <small>สำหรับ Debug ปุ่มตรวจคำตอบจะทดสอบกับ Input/Output เป้าหมายของโจทย์ก่อนประเมินโค้ดเพิ่มเติม · ผลลองรันจาก Input ที่กรอกเองไม่ใช่ผลตรวจคะแนน</small>
    </div>
  );
}
