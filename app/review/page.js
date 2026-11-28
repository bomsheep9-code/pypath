"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getChapterTitle, getQuestionFormatLabel, loadChapterQuestions } from "@/lib/questions";
import { useChapters } from "@/lib/chapters";
import { clearOfficialMistakeNotebook, officialOf, refreshOfficialProgress } from "@/lib/secure-progress";
import { ensureAuthenticated } from "@/lib/firebase";
import ButtonIcon from "@/components/ButtonIcon";

export default function Review() {
  const chapterList = useChapters();
  const [profile, setProfile] = useState({});
  const [questionLookup, setQuestionLookup] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  // useMemo เพื่อให้ได้ array ตัวเดิมระหว่าง render (ใช้เป็น dependency ของ useEffect)
  const mistakeBook = useMemo(() => officialOf(profile).mistakeBook, [profile]);
  useEffect(() => {
    let active = true;
    async function loadReview() {
      try {
        const user = await ensureAuthenticated();
        if (!active) return;
        if (!user) { window.location.href = "/login"; return; }
        const nextProfile = await refreshOfficialProgress();
        const chapterIds = [...new Set(officialOf(nextProfile).mistakeBook.map((item) => Number(item.chapterId)).filter(Boolean))];
        const banks = await Promise.all(chapterIds.map(async (chapterId) => ({ chapterId, questions: await loadChapterQuestions(chapterId) })));
        if (!active) return;
        const lookup = {};
        banks.forEach(({ chapterId, questions }) => questions.forEach((question) => { lookup[`${chapterId}-${question.id}`] = question; }));
        setProfile(nextProfile);
        setQuestionLookup(lookup);
      } catch (error) {
        if (active) setLoadError(`โหลดรายการทบทวนไม่สำเร็จ: ${error.message}`);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReview();
    return () => { active = false; };
  }, []);

  const mistakes = useMemo(() => mistakeBook.map((item) => ({...item, question: questionLookup[`${item.chapterId}-${item.questionId}`]})).filter((item)=>item.question), [mistakeBook, questionLookup]);
  const chapterGroups = useMemo(() => {
    const groups = new Map();
    mistakes.forEach((item) => {
      const chapterId = Number(item.chapterId);
      if (!groups.has(chapterId)) groups.set(chapterId, []);
      groups.get(chapterId).push(item);
    });
    const order = new Map(chapterList.map((chapter, index) => [Number(chapter.id), index]));
    return [...groups].sort(([a], [b]) => (order.get(a) ?? a + chapterList.length) - (order.get(b) ?? b + chapterList.length));
  }, [mistakes, chapterList]);

  async function clearNotebook() {
    try {
      setProfile(await clearOfficialMistakeNotebook());
    } catch (error) {
      window.alert(`ล้างรายการไม่สำเร็จ: ${error.message}`);
    }
  }

  return <main className="shell"><div className="frame">
    <header className="pageToolbar"><div className="pageTitle"><ButtonIcon name="notebook" className="brandIcon" /> ทบทวนข้อที่ตอบผิด</div><div className="row"><Link className="btn" href="/"><ButtonIcon name="back" /> กลับ</Link>{mistakes.length>0&&<button className="btn danger" onClick={clearNotebook}><ButtonIcon name="trash" /> ล้างรายการ</button>}</div></header>
    <section className="content">
      {loading ? <p role="status">กำลังโหลดรายการทบทวน...</p> : loadError ? <p role="alert">{loadError}</p> : mistakes.length===0 ? <div className="panel emptyState"><div className="reviewEmptyIcon">✓</div><h2>ยังไม่มีข้อที่ต้องทบทวน</h2><p>เมื่อมีข้อที่ตอบผิด ระบบจะเก็บคำถามไว้ให้อัตโนมัติ</p><Link className="btn primary" href="/chapter"><ButtonIcon name="book" /> ไปที่บทเรียน</Link></div> : <div className="reviewChapters"><p className="reviewChapterTotal">{chapterGroups.length} บท · {mistakes.length} ข้อที่ต้องทบทวน</p>{chapterGroups.map(([groupChapterId, chapterMistakes], index) => <details className="reviewChapterGroup" key={groupChapterId} open={index === 0}><summary><span className="reviewChapterHeading"><span className="eyebrow">บทที่ {groupChapterId}</span><strong>{getChapterTitle(groupChapterId, chapterList)}</strong></span><span className="reviewChapterCount">{chapterMistakes.length} ข้อ</span></summary><div className="reviewGrid">{chapterMistakes.map(({chapterId,questionId,question})=><article className="panel reviewCard" key={`${chapterId}-${questionId}`}><span className="eyebrow">CH {chapterId} · Q {questionId} · {question.skill} · {getQuestionFormatLabel(question)}</span><h3>{question.question}</h3>{question.code&&<div className="code">{question.code}</div>}<div className="explanationBox">ส่งคำตอบในหน้าแบบฝึกหัดเพื่อดูคำอธิบาย</div><Link className="btn" href={`/battle?chapter=${chapterId}&stage=${question.stage}&questionId=${encodeURIComponent(questionId)}&review=1`}><ButtonIcon name="refresh" /> ฝึกข้อนี้อีกครั้ง</Link></article>)}</div></details>)}</div>}
    </section>
  </div></main>;
}
