"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { loadChapterLesson } from "@/lib/questions";
import { useChapters } from "@/lib/chapters";
import { ensureAuthenticated } from "@/lib/firebase";

function LessonContent() {
  const searchParams = useSearchParams();
  const chapters = useChapters();
  const raw = Number(searchParams.get("chapter") || "1");
  const chapterId = Number.isInteger(raw) && raw >= 1 ? raw : 1;
  const chapterIndex = chapters.findIndex((item) => item.id === chapterId);
  const meta = chapters[chapterIndex] || { title: "", objectives: [] };
  const previous = chapterIndex > 0 ? chapters[chapterIndex - 1] : null;
  const [lesson, setLesson] = useState(null);
  const [message, setMessage] = useState("กำลังโหลดบทเรียน...");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLesson(null);
    setMessage("กำลังโหลดบทเรียน...");
    ensureAuthenticated().then((user) => {
      if (!active) return;
      if (!user) { window.location.href = "/login"; return; }
      loadChapterLesson(chapterId)
        .then((nextLesson) => { if (active) { setLesson(nextLesson); setMessage(""); } })
        .catch((error) => { if (active) setMessage(`โหลดบทเรียนไม่สำเร็จ: ${error.message}`); });
    });
    return () => { active = false; };
  }, [chapterId]);

  return (
    <main className="shell tutorialShell lessonTutorialPage">
      <div className="frame tutorialFrame">


        <div className="tutorialLayout lessonTutorialLayout">
          <button className="lessonContentsToggle" type="button" aria-expanded={menuOpen} aria-controls="lesson-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "ซ่อนสารบัญ" : "ดูสารบัญบทเรียน"}</button>
          <aside id="lesson-navigation" className={`tutorialSidebar lessonTutorialSidebar${menuOpen ? " isOpen" : ""}`} aria-label="สารบัญบทเรียน">
            <h2>บทเรียน Python</h2>
            <nav>
              <Link className="lessonCatalogLink" href="/chapter">
                <span className="lessonCatalogIcon" aria-hidden="true">⌂</span>
                <span className="lessonCatalogLabel">บทเรียนและแบบฝึกหัด</span>
                <span className="lessonCatalogArrow" aria-hidden="true">›</span>
              </Link>
            </nav>
            <h3>สารบัญ</h3>
            <nav>
              {chapters.map((item) => (
                <Link
                  key={item.id}
                  className={`lessonChapterLink${item.id === chapterId ? " active" : ""}`}
                  href={`/lesson?chapter=${item.id}`}
                >
                  <span className="lessonChapterNumber" aria-hidden="true">{item.id}</span>
                  <span className="lessonChapterLabel">บทที่ {item.id}: {item.title}</span>
                  <span className="lessonChapterArrow" aria-hidden="true">›</span>
                </Link>
              ))}
            </nav>
          </aside>

          <article className="tutorialMain lessonTutorialMain">
            <header className="tutorialPageHeader">
              <p className="tutorialKicker">บทที่ {chapterId}</p>
              <h1>{lesson ? lesson.title : meta.title || "Python Lesson"}</h1>
              <div className="tutorialPager">
                {previous ? <Link className="tutorialNavButton" href={`/lesson?chapter=${previous.id}`}>‹ บทก่อนหน้า</Link> : <Link className="tutorialNavButton" href="/chapter">‹ สารบัญบทเรียน</Link>}
                <Link className="tutorialNavButton" href={`/battle?chapter=${chapterId}&stage=1`}>อ่านจบแล้ว · เริ่ม Quiz ›</Link>
              </div>
            </header>

            {!lesson ? (
              <p className="tutorialStatus">{message}</p>
            ) : (
              <>
                <section className="tutorialIntroBox lessonIntroBox">
                  <h2>บทที่ {chapterId} — {meta.title}</h2>
                  <p>{lesson.summary}</p>
                </section>

                <section className="tutorialSection">
                  <h2>จุดประสงค์การเรียนรู้</h2>
                  <ul className="tutorialBulletList">{meta.objectives.map((item) => <li key={item}>{item}</li>)}</ul>
                </section>

                <section className="tutorialSection">
                  <h2>แนวคิดสำคัญ</h2>
                  <ul className="tutorialBulletList">{lesson.keyPoints.map((item) => <li key={item}>{item}</li>)}</ul>
                </section>

                <section className="tutorialSection">
                  <h2>ตัวอย่างโค้ด</h2>
                  <p>อ่านตัวอย่างทีละส่วน แล้วลองสังเกตว่าแต่ละบรรทัดทำหน้าที่อะไร</p>
                  {lesson.examples.map((example) => (
                    <div className="tutorialExampleBox lessonExampleBox" key={example.title}>
                      <div className="tutorialExampleHead">{example.title}</div>
                      <div className="tutorialExampleBody">
                        <pre className="tutorialCode"><code>{example.code}</code></pre>
                        {example.input && <div className="lessonExampleResult"><strong>Input ตัวอย่าง</strong><pre className="tutorialCode"><code>{example.input}</code></pre></div>}
                        {example.output && <div className="lessonExampleResult"><strong>Output ที่ได้</strong><pre className="tutorialCode lessonExpectedOutput"><code>{example.output}</code></pre></div>}
                        <p>{example.note}</p>
                      </div>
                    </div>
                  ))}
                </section>

                <aside className="tutorialNoteBox"><strong>ข้อแนะนำ:</strong> {lesson.tip}</aside>

                <section className="tutorialSection lessonPracticeNext">
                  <h2>พร้อมฝึกแล้วหรือยัง?</h2>
                  <p>เริ่มจาก Quiz เพื่อทบทวนแนวคิด เมื่อผ่าน Quiz ทั้ง 3 ด่าน ระบบจะปลดล็อก Code Challenge ให้ลองเขียนโค้ดด้วยตัวเอง</p>
                  <div className="tutorialPager tutorialPagerBottom">
                    {previous ? <Link className="tutorialNavButton" href={`/lesson?chapter=${previous.id}`}>‹ ทบทวนบทก่อนหน้า</Link> : <Link className="tutorialNavButton" href="/chapter">‹ สารบัญบทเรียน</Link>}
                    <Link className="tutorialNavButton" href={`/battle?chapter=${chapterId}&stage=1`}>เริ่ม Quiz ด่าน 1 ›</Link>
                    <Link className="tutorialNavButton" href={`/code-challenge?chapter=${chapterId}`}>ดู Code Challenge</Link>
                  </div>
                </section>
              </>
            )}
          </article>
        </div>
      </div>
    </main>
  );
}

export default function Lesson() {
  return <Suspense fallback={<main className="shell tutorialShell"><p>กำลังโหลด...</p></main>}><LessonContent /></Suspense>;
}
