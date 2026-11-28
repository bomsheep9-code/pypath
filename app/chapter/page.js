"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_STAGE_COUNTS, lastChapterOf, nextChapterOf, useChapters } from "@/lib/chapters";
import { officialOf, refreshOfficialProgress } from "@/lib/secure-progress";
import { includesChapter } from "@/lib/official-defaults";
import { ensureAuthenticated } from "@/lib/firebase";
import { completedStagesOf, chapterUnlocked, missionStepUnlocked } from "@/lib/unlock-rules";

const CHAPTER_LOCK_NOTE = "ผ่านทดสอบท้ายบทของบทก่อนหน้าเพื่อปลดล็อก";

function missionDone(official, field, chapterId) {
  return includesChapter(official[field], chapterId);
}

function buildSteps(chapterId, completedStage, official, stageCounts, isAdmin = false, chapterOpen = true) {
  const quiz = (stage, title, desc) => ({
    key: `quiz${stage}`,
    type: "practice",
    number: stage + 1,
    title,
    desc,
    meta: `${stageCounts[stage] || 0} ข้อ · ผ่านอย่างน้อย 70%`,
    href: `/battle?chapter=${chapterId}&stage=${stage}`,
    done: completedStagesOf(official, chapterId).includes(stage),
    locked: false,
    lockNote: chapterOpen ? `ผ่านแบบฝึกหัด ${stage - 1} ก่อน` : CHAPTER_LOCK_NOTE,
  });

  const codeDone = missionDone(official, "codeCompletedChapters", chapterId);
  const debugDone = missionDone(official, "debugCompletedChapters", chapterId);
  const finalDone = missionDone(official, "finalCompletedChapters", chapterId);

  const steps = [
    {
      key: "lesson",
      type: "lesson",
      number: 1,
      title: "อ่านบทเรียน",
      desc: "ทำความเข้าใจแนวคิดและดูตัวอย่างโค้ดก่อนเริ่มทำแบบฝึกหัด",
      meta: "ประมาณ 5–10 นาที",
      href: `/lesson?chapter=${chapterId}`,
      done: completedStage >= 1,
      locked: !isAdmin && !chapterOpen,
      lockNote: CHAPTER_LOCK_NOTE,
    },
    quiz(1, "แบบฝึกหัด 1 · พื้นฐาน", "ทบทวนแนวคิดหลักของบท"),
    quiz(2, "แบบฝึกหัด 2 · ประยุกต์", "อ่านโค้ดและวิเคราะห์ผลลัพธ์"),
    quiz(3, "แบบฝึกหัด 3 · สรุปบท", "โจทย์รวมที่เชื่อมโยงความรู้ทั้งบท"),
    {
      key: "code",
      type: "coding",
      number: 5,
      title: "ฝึกเขียนโค้ด",
      desc: "เขียน Python จากโจทย์และทดลองรันโค้ดด้วยตัวเอง",
      meta: "ฝึกเขียนโค้ด",
      href: `/code-challenge?chapter=${chapterId}`,
      done: codeDone,
      locked: !missionStepUnlocked(official, "code", chapterId, isAdmin),
      lockNote: chapterOpen ? "ผ่านแบบฝึกหัด 3 ก่อน" : CHAPTER_LOCK_NOTE,
    },
    {
      key: "debug",
      type: "coding",
      number: 6,
      title: "ฝึกแก้โค้ด",
      desc: "ค้นหา Error และแก้โค้ดให้ทำงานได้ถูกต้อง",
      meta: "ฝึกแก้ปัญหา",
      href: `/debug?chapter=${chapterId}`,
      done: debugDone,
      locked: !missionStepUnlocked(official, "debug", chapterId, isAdmin),
      lockNote: chapterOpen ? "ผ่านกิจกรรมฝึกเขียนโค้ดให้ครบก่อน" : CHAPTER_LOCK_NOTE,
    },
    {
      key: "final",
      type: "final",
      number: 7,
      title: "ทดสอบท้ายบท",
      desc: "สรุปและทดสอบทักษะของบท เลือกทำได้ทุกเมื่อ",
      meta: "ขั้นสุดท้ายของบท",
      href: `/final-chapter?chapter=${chapterId}`,
      done: finalDone,
      locked: !missionStepUnlocked(official, "final", chapterId, isAdmin),
      lockNote: chapterOpen ? "ผ่านกิจกรรมฝึกแก้โค้ดให้ครบก่อน" : CHAPTER_LOCK_NOTE,
    },
  ];

  return steps.map((step) => {
    if (isAdmin) return { ...step, locked: false };
    if (!chapterOpen && !step.done) return { ...step, locked: true, lockNote: CHAPTER_LOCK_NOTE };
    return step;
  });
}

function findNextStep(steps) {
  return steps.find((step) => !step.done && !step.locked) || null;
}

function chapterStatusText({ done, current, locked }) {
  if (done) return "เรียนจบแล้ว";
  if (locked) return "ยังไม่ปลดล็อก";
  if (current) return "กำลังเรียน";
  return "เปิดเรียนได้";
}

export default function Chapter() {
  const chapters = useChapters();
  const totalChapters = chapters.length;
  const lastChapter = lastChapterOf(chapters);
  const [profile, setProfile] = useState({ username: "" });
  const [selectedChapter, setSelectedChapter] = useState(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    try {
      setSidebarCollapsed(window.localStorage.getItem("pylearning:chapter-sidebar-collapsed") === "1");
    } catch {}
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((current) => {
      const next = !current;
      try { window.localStorage.setItem("pylearning:chapter-sidebar-collapsed", next ? "1" : "0"); } catch {}
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    ensureAuthenticated().then((user) => {
      if (!active) return;
      if (!user) { window.location.href = "/login"; return; }

      refreshOfficialProgress().then((parsed) => {
        if (!active) return;
        setProfile(parsed);
        const activeChapter = Math.max(1, Number(officialOf(parsed).resumeChapter || officialOf(parsed).highestStage || 1));
        setSelectedChapter(activeChapter);
      }).catch(() => { if (active) window.location.href = "/login"; });

      user.getIdTokenResult(true).then((token) => {
        if (active) setIsAdmin(token.claims.admin === true);
      }).catch(() => {});
    });
    return () => { active = false; };
  }, []);

  const official = useMemo(() => officialOf(profile), [profile]);
  const currentChapter = Math.max(1, Number(official.resumeChapter || official.highestStage || 1));
  const completedChapters = useMemo(
    () => chapters.filter((item) => missionDone(official, "finalCompletedChapters", item.id)).length,
    [official, chapters],
  );
  const overallPercent = totalChapters ? Math.round((completedChapters / totalChapters) * 100) : 0;

  const selected = chapters.find((item) => item.id === selectedChapter) || chapters[0] || null;
  const selectedCompletedStage = selected ? Number(official.stageProgress?.[`ch${selected.id}`] || 0) : 0;
  const selectedCounts = selected?.questionCounts || DEFAULT_STAGE_COUNTS;
  const selectedOpen = selected ? chapterUnlocked(official, selected.id, isAdmin) : false;
  const selectedSteps = selected ? buildSteps(selected.id, selectedCompletedStage, official, selectedCounts, isAdmin, selectedOpen) : [];
  const selectedCoreSteps = selectedSteps.filter((step) => step.type === "lesson" || step.type === "practice");
  const selectedExtraSteps = selectedSteps.filter((step) => step.type === "coding" || step.type === "final");
  const selectedNextCoreStep = findNextStep(selectedCoreSteps);
  const selectedNextExtraStep = findNextStep(selectedExtraSteps);
  const selectedNextStep = selectedNextCoreStep || selectedNextExtraStep;
  const selectedDone = selected ? missionDone(official, "finalCompletedChapters", selected.id) : false;
  const selectedLocked = selected ? !selectedDone && !chapterUnlocked(official, selected.id, isAdmin) : false;
  const selectedCurrent = selected ? selected.id === currentChapter && !selectedDone : false;
  const selectedIndex = selected ? chapters.findIndex((item) => item.id === selected.id) : -1;
  const previous = selectedIndex > 0 ? chapters[selectedIndex - 1] : null;
  const following = selected ? nextChapterOf(chapters, selected.id) : null;

  const continueChapter = chapters.find((item) => Number(item.id) === currentChapter) || selected;
  const continueStage = continueChapter ? Number(official.stageProgress?.[`ch${continueChapter.id}`] || 0) : 0;
  const continueCounts = continueChapter?.questionCounts || DEFAULT_STAGE_COUNTS;
  const continueOpen = continueChapter ? chapterUnlocked(official, continueChapter.id, isAdmin) : false;
  const continueSteps = continueChapter ? buildSteps(continueChapter.id, continueStage, official, continueCounts, isAdmin, continueOpen) : [];
  const continueStep = continueSteps.find((step) => step.key === official.resumeStep && !step.done) || findNextStep(continueSteps);

  const openChapter = (id, scroll = true) => {
    setSelectedChapter(id);
    setMobileMenuOpen(false);
    if (!scroll) return;
    window.setTimeout(() => {
      document.getElementById("chapter-reader")?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.querySelector(`[data-chapter-nav="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }, 0);
  };

  return (
    <main className="shell courseDocsShell chapterSimplePage">
      <div className="frame">


        <div className={`courseDocsLayout ${sidebarCollapsed ? "sidebarCollapsed" : ""}`}>
          <aside className={`courseSideNav ${mobileMenuOpen ? "mobileOpen" : ""} ${sidebarCollapsed ? "collapsed" : ""}`} aria-label="สารบัญหลักสูตร Python">
            <button
              type="button"
              className="desktopSideCollapse"
              onClick={toggleSidebarCollapsed}
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? "กางแถบรายการบทเรียน" : "พับแถบรายการบทเรียน"}
              title={sidebarCollapsed ? "กางเมนูบทเรียน" : "พับเมนูบทเรียน"}
            >
              <span aria-hidden="true">{sidebarCollapsed ? "›" : "‹"}</span>
            </button>
            <div className="sideCourseIntro">
              <div>
                <h2>บทเรียน Python</h2>
                <p>{completedChapters}/{totalChapters} บทเรียนจบแล้ว</p>
              </div>
              <button
                type="button"
                className="sideMenuToggle"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((value) => !value)}
              >
                {mobileMenuOpen ? "ปิดรายการ" : "ดูรายการทั้งหมด"}
              </button>
              <div className="sideProgressTrack" aria-hidden="true"><span style={{ width: `${overallPercent}%` }} /></div>
            </div>

            <nav className="chapterTree" aria-label="รายการบทเรียน">
              {chapters.map((item) => {
                const done = missionDone(official, "finalCompletedChapters", item.id);
                const locked = !done && !chapterUnlocked(official, item.id, isAdmin);
                const current = item.id === currentChapter && !done;
                const active = item.id === selected?.id;
                return <div className="chapterContentsGroup" key={item.id}><button type="button" data-chapter-nav={item.id}
                  className={`chapterSelectRow ${active ? "active" : ""} ${done ? "isCompleted" : ""} ${locked ? "isLocked" : ""}`}
                  aria-current={active ? "true" : undefined}
                  onClick={() => openChapter(item.id)}>
                  <span className="chapterSelectNumber" aria-hidden="true"><span className="chapterNumberDigit">{item.id}</span></span>
                  <span><strong>{item.title}</strong><small className={done ? "chapterStatusDone" : ""}>{chapterStatusText({ done, current, locked })}</small></span>
                </button>
                  {active && <nav className="chapterSelectedContents" aria-label={`กิจกรรมบทที่ ${item.id}`}>
                    {selectedSteps.map((step) => step.locked
                      ? <span key={step.key} className="chapterSubActivity isLocked" title={step.lockNote}><span className="chapterSubActivityIcon" aria-hidden="true">{step.number}</span><span className="chapterSubActivityTitle">{step.title}</span><small>ล็อก</small></span>
                      : <Link key={step.key} href={step.href} className={`chapterSubActivity${step.done ? " isDone" : ""}`}><span className="chapterSubActivityIcon" aria-hidden="true">{step.done ? "✓" : step.number}</span><span className="chapterSubActivityTitle">{step.title}</span><span className="chapterSubActivityArrow" aria-hidden="true">→</span></Link>)}
                  </nav>}
                </div>;
              })}
            </nav>

            <div className="sideUtilityLinks">
              <Link href={selected ? `/review?chapter=${selected.id}` : "/review"}>ทบทวนข้อที่ตอบผิด</Link>
              <Link href="/profile">ความคืบหน้าและรางวัล</Link>
            </div>
          </aside>

          <section className="courseReader" id="chapter-reader">
            <nav className="courseBreadcrumb docsBreadcrumb" aria-label="Breadcrumb">
              <Link href="/">หน้าแรก</Link><span>/</span><span>บทเรียน Python</span>
            </nav>

            {continueChapter && continueStep && selected?.id !== continueChapter.id && (
              <div className="resumeNotice">
                <span>จุดที่กำลังเรียน: บทที่ {continueChapter.id} · {continueStep.title}</span>
                <button type="button" onClick={() => openChapter(continueChapter.id)}>กลับไปเรียนต่อ</button>
              </div>
            )}

            

            {selected && (
              <article className="chapterReaderArticle">
                <header className="chapterReaderHeader">
                  <div className="chapterReaderMeta">
                    <span>บทที่ {selected.id} จาก {totalChapters}</span>
                    <span>·</span>
                    <span>{chapterStatusText({ done: selectedDone, current: selectedCurrent, locked: selectedLocked })}</span>
                  </div>
                  <h1>{selected.title}</h1>
                  {selected.description && <p>{selected.description}</p>}
                </header>

                <div className="chapterPager chapterPagerTop" aria-label="เปลี่ยนบทเรียน">
                  {previous ? <button type="button" onClick={() => openChapter(previous.id)}>‹ บทก่อนหน้า</button> : <Link href="/">‹ หน้าแรก</Link>}
                  {following ? <button type="button" onClick={() => openChapter(following.id)}>บทถัดไป ›</button> : <span />}
                </div>

                {selectedNextStep && !selectedLocked && (
                  <div className="uxChapterContinue" role="region" aria-label="กิจกรรมถัดไป">
                    <div><span className="eyebrow">กิจกรรมที่แนะนำ</span><strong>{selectedNextStep.title}</strong><p>{selectedNextStep.desc}</p></div>
                    <Link href={selectedNextStep.href} className="btn primary">เริ่มกิจกรรมนี้ →</Link>
                  </div>
                )}
                <section className="chapterActivitySection" aria-labelledby="chapter-activities-title">
                  <div className="chapterActivityHeading">
                    <h3 id="chapter-activities-title">กิจกรรมในบทนี้</h3>
                    <span aria-live="polite">ทำแล้ว {selectedSteps.filter((step) => step.done).length} จาก {selectedSteps.length} กิจกรรม</span>
                  </div>
                  <ol className="chapterActivityList">
                    {selectedSteps.map((step) => <li key={step.key} className={`chapterActivityRow ${step.done ? "isDone" : step.locked ? "isLocked" : step.key === selectedNextStep?.key ? "isNext" : ""}`}>
                      <span className="chapterActivityNumber" aria-hidden="true">{step.done ? "✓" : step.number}</span>
                      <div className="chapterActivityDescription"><h4>{step.title}</h4><p>{step.desc}</p><small>{step.locked ? step.lockNote : step.meta}</small></div>
                      {step.locked
                        ? <span className="chapterActivityLocked">ยังไม่ปลดล็อก</span>
                        : <Link href={step.href} aria-label={`${step.done ? "ทบทวน" : step.key === selectedNextStep?.key ? "เริ่มทำ" : "เปิด"} ${step.title}`}>{step.done ? "ทบทวน" : step.key === selectedNextStep?.key ? "เริ่มทำ →" : <span className="chapterActivityOpenIcon" aria-hidden="true">›</span>}</Link>}
                    </li>)}
                  </ol>
                </section>

                <div className="readerUtilityLinks">
                  <Link href={`/review?chapter=${selected.id}`}>ทบทวนข้อที่ตอบผิดในบทนี้</Link>
                  {selectedDone && following && (
                    <button type="button" onClick={() => openChapter(following.id)}>ไปบทที่ {following.id} ต่อ</button>
                  )}
                </div>

                {isAdmin && (
                  <div className="readerAdminTools">
                    <strong>Admin · Chapter {selected.id}</strong>
                    <Link href={`/admin/content?chapter=${selected.id}`}>เพิ่ม Quiz / Lesson</Link>
                    <Link href={`/admin/questions?kind=code&chapter=${selected.id}`}>เพิ่ม Code</Link>
                    <Link href={`/admin/questions?kind=debug&chapter=${selected.id}`}>เพิ่ม Debug</Link>
                    <Link href={`/admin/questions?kind=final&chapter=${selected.id}`}>เพิ่ม Final Chapter</Link>
                  </div>
                )}
              </article>
            )}

            <div className="chapterPager chapterPagerBottom" aria-label="เปลี่ยนบทเรียน">
              {previous ? (
                <button type="button" onClick={() => openChapter(previous.id)}>‹ บท {previous.id}: {previous.title}</button>
              ) : <span />}
              {following ? (
                <button type="button" onClick={() => openChapter(following.id)}>บท {following.id}: {following.title} ›</button>
              ) : <span />}
            </div>

            <footer className="docsCourseFooter">
              <p>ข้อที่ตอบผิดจะถูกเก็บไว้ให้คุณกลับมาทบทวนภายหลัง</p>
            </footer>
          </section>
        </div>
      </div>
    </main>
  );
}
