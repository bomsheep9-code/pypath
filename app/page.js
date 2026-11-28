"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getSecureAppSettings,
  officialOf,
  refreshOfficialProgress,
} from "@/lib/secure-progress";
import { ensureAuthenticated } from "@/lib/firebase";
import { getExpProgress } from "@/lib/exp-progress";

const emptyPlayer = { username: "" };
const defaultSettings = {
  dailyAnswerGoal: 10,
  dailyCorrectGoal: 7,
  multiplayerQuestionSeconds: 30,
};

export default function Home() {
  const [player, setPlayer] = useState(emptyPlayer);
  const [message, setMessage] = useState("กำลังโหลดข้อมูล...");
  const [appSettings, setAppSettings] = useState(defaultSettings);

  


  useEffect(() => {
    let active = true;

    async function loadHome() {
      try {
        const user = await ensureAuthenticated();
        if (!active) return;
        if (!user) {
          window.location.href = "/login";
          return;
        }

        const [profile, settingsResult] = await Promise.all([
          refreshOfficialProgress(),
          getSecureAppSettings().catch(() => ({ settings: defaultSettings })),
        ]);
        if (!active) return;
        setPlayer({ ...emptyPlayer, ...profile });
        setAppSettings({
          ...defaultSettings,
          ...(settingsResult?.settings || {}),
        });
        setMessage("");
      } catch {
        if (active) setMessage("โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ");
      }
    }

    loadHome();
    return () => {
      active = false;
    };
  }, []);

  if (message) {
    const failed = message.includes("ไม่สำเร็จ");
    return <main className="shell tutorialShell homeTutorialPage">
      <div className="frame tutorialFrame">
        <section className="tutorialMain homeTutorialMain">
          <div className="panel homeLoadState" role={failed ? "alert" : "status"} aria-live="polite">
            <div className="homeLoadIcon" aria-hidden="true">{failed ? "!" : "…"}</div>
            <div>
              <h1>{failed ? "ไม่สามารถโหลดหน้าแรกได้" : "กำลังเตรียมบทเรียน"}</h1>
              <p>{message}</p>
              {failed && <a className="btn primary" href="/">ลองโหลดอีกครั้ง</a>}
            </div>
          </div>
        </section>
      </div>
    </main>;
  }

  const official = officialOf(player);
  const xp = getExpProgress(official.totalExp);
  const answerGoal = Math.max(1, Number(appSettings.dailyAnswerGoal || 10));
  const correctGoal = Math.max(1, Math.min(answerGoal, Number(appSettings.dailyCorrectGoal || 7)));
  const answered = Math.max(0, Math.min(answerGoal, Number(official.dailyAnswered || 0)));
  const correct = Math.max(0, Math.min(correctGoal, Number(official.dailyCorrect || 0)));
  const missionDone = answered >= answerGoal && correct >= correctGoal;
  const currentChapter = Math.max(1, Number(official.resumeChapter || official.highestStage || 1));

  return (
    <main className="shell tutorialShell homeTutorialPage">
      <div className="frame tutorialFrame">

        <div className="tutorialLayout">
          

          <section className="tutorialMain homeTutorialMain">
            <header className="homeWelcome">
              <h1>เรียน Python</h1>
              <p>สวัสดี {player.username || "ผู้เรียน"} วันนี้มาเรียนต่ออีกนิดกัน</p>
            </header>

            <section className="tutorialIntroBox" aria-labelledby="continue-heading">
              <span className="homeChapterLabel">บทปัจจุบัน · บทที่ {currentChapter}</span>
              <h2 id="continue-heading">เรียนต่อจากตรงนี้</h2>
              <p>เริ่มจากบทเรียน แล้วฝึกทำแบบฝึกหัดทีละขั้น ระบบจะบันทึกความก้าวหน้าให้โดยอัตโนมัติ</p>
              <div className="tutorialIntroActions">
                <Link className="tutorialPrimaryButton" href="/chapter">เรียนต่อ · บทที่ {currentChapter} →</Link>
                <button type="button" className="tutorialTextLink" onClick={() => window.dispatchEvent(new Event("pylearning:open-help"))}>วิธีใช้งาน</button>
              </div>
            </section>

            <section className="codingTracks" aria-labelledby="coding-tracks-heading">
              <div className="codingTracksHeading"><div><span className="eyebrow">PYTHON COURSES</span><h2 id="coding-tracks-heading">เลือกหัวข้อที่อยากฝึก</h2></div><p>เรียนทีละบท หรือเลือกฝึกเขียนโค้ดและแก้ข้อผิดพลาดได้จากที่นี่</p></div>
              <div className="codingTrackList">
                <Link href="/chapter" className="codingTrackItem"><span className="codingTrackIndex">01</span><span className="codingTrackText"><strong>Python Learning Path</strong><small>บทเรียนพร้อมตัวอย่างและแบบฝึกหัดตาม Chapter</small></span><span className="codingTrackArrow" aria-hidden="true">→</span></Link>
                <Link href="/code-challenge" className="codingTrackItem"><span className="codingTrackIndex">02</span><span className="codingTrackText"><strong>Python Code Challenge</strong><small>ลองเขียน Python และรัน Output ด้วยตัวเอง</small></span><span className="codingTrackArrow" aria-hidden="true">→</span></Link>
                <Link href="/debug" className="codingTrackItem"><span className="codingTrackIndex">03</span><span className="codingTrackText"><strong>Debugging Lab</strong><small>แก้ Bug แล้วทดสอบ Input และ Expected Output</small></span><span className="codingTrackArrow" aria-hidden="true">→</span></Link>
                <Link href="/final-chapter" className="codingTrackItem"><span className="codingTrackIndex">04</span><span className="codingTrackText"><strong>Final Code Challenge</strong><small>ตรวจความเข้าใจท้ายบทและสะสมความสำเร็จ</small></span><span className="codingTrackArrow" aria-hidden="true">→</span></Link>
              </div>
            </section>

            <div className="homeOverview">
            <section className="tutorialSection" aria-labelledby="progress-heading">
              <h2 id="progress-heading">ความคืบหน้าของฉัน</h2>
              <div className="tutorialDataTable" role="table" aria-label="ความคืบหน้าของผู้เรียน">
                <div role="row"><span role="cell">บทปัจจุบัน</span><b role="cell">บทที่ {currentChapter}</b></div>
                <div role="row"><span role="cell">เลเวล</span><b role="cell">{xp.level}</b></div>
                <div role="row"><span role="cell">EXP ระดับนี้</span><b role="cell">{xp.exp.toLocaleString("en-US")} / {xp.requiredExp.toLocaleString("en-US")}</b></div>
                <div role="row"><span role="cell">เรียนต่อเนื่อง</span><b role="cell">{Number(official.learningStreak || 0)} วัน</b></div>
              </div>
              <div className="tutorialProgress" aria-label={`EXP ${xp.percent}%`}>
                <span style={{ width: `${xp.percent}%` }} />
              </div>
              <p className="tutorialMuted">อีก {xp.toNext.toLocaleString("en-US")} EXP ถึง Level {xp.level + 1}</p>
              <Link href="/profile" className="uxProgressLink">ดูความคืบหน้าและรางวัลทั้งหมด →</Link>
            </section>

            <section className="tutorialSection" aria-labelledby="mission-heading">
              <h2 id="mission-heading">เป้าหมายวันนี้</h2>
              <p>เป้าหมายวันนี้: ตอบอย่างน้อย {answerGoal} ข้อ และตอบถูกอย่างน้อย {correctGoal} ข้อ</p>
              <div className="tutorialExerciseBox">
                <div className="tutorialExerciseTitle">เป้าหมายวันนี้ {missionDone ? "— ทำครบแล้ว" : ""}</div>
                <div className="tutorialMissionLine"><span>ตอบแล้ว</span><b>{answered} / {answerGoal}</b></div>
                <div className="tutorialProgress small"><span style={{ width: `${Math.min(100, (answered / answerGoal) * 100)}%` }} /></div>
                <div className="tutorialMissionLine"><span>ตอบถูก</span><b>{correct} / {correctGoal}</b></div>
                <div className="tutorialProgress small"><span style={{ width: `${Math.min(100, (correct / correctGoal) * 100)}%` }} /></div>
              </div>
            </section>

            </div>

          </section>
        </div>
      </div>


    </main>
  );
}
