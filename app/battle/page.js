"use client";

// Practice route kept as /battle for compatibility, but the experience is learning-first gamification.
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { getChapterStageQuestions, getQuestionFormatLabel, loadChapterQuestions } from "@/lib/questions";
import { buildHintLevels } from "@/lib/progress";
import { ensureAuthenticated } from "@/lib/firebase";
import ButtonIcon from "@/components/ButtonIcon";
import MixedQuestionInteraction from "@/components/MixedQuestionInteraction";
import { isStagePassed, requiredCorrectForPass } from "@/lib/pass-threshold";
import { useChapters } from "@/lib/chapters";
import { stageLockReason, stageUnlocked } from "@/lib/unlock-rules";
import {
  officialOf,
  refreshOfficialProgress,
  completeSecureQuizStage,
  saveOfficialToLocal,
  secureProgressEnabled,
  submitSecureQuizAnswer,
} from "@/lib/secure-progress";

const STAGES = {
  1: { name: "Practice Set 1 · พื้นฐาน (Foundation)", icon: "", detail: "ทบทวนแนวคิดพื้นฐานของบท" },
  2: { name: "Practice Set 2 · ประยุกต์ (Application)", icon: "", detail: "นำความรู้ไปอ่านและวิเคราะห์โค้ด" },
  3: { name: "Practice Set 3 · สรุปบท (Final)", icon: "", detail: "โจทย์สรุปและเชื่อมโยงความรู้ทั้งบท" },
};
const PASS_PERCENT = 70;

function shuffleQuestions(items = []) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function BattleContent() {
  const router = useRouter();

  const chapters = useChapters();
  const previousOfficialRef = useRef(null);
  const quizRunIdRef = useRef(null);
  const searchParams = useSearchParams();
  const chapterId = Math.max(1, Math.floor(Number(searchParams.get("chapter") || "1")) || 1);
  const stage = Math.min(3, Math.max(1, Number(searchParams.get("stage") || "1")));
  const reviewQuestionId = searchParams.get("review") === "1" ? searchParams.get("questionId") || "" : "";
  const singleQuestionReview = Boolean(reviewQuestionId);
  const stageMeta = STAGES[stage];
  const [questions, setQuestions] = useState([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [earnedExp, setEarnedExp] = useState(0);
  const [lastExpGain, setLastExpGain] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreakRun, setMaxStreakRun] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selected, setSelected] = useState(null);
  const [answerCorrect, setAnswerCorrect] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [hintLevel, setHintLevel] = useState(0);
  const [done, setDone] = useState(false);
  const [passed, setPassed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [submittedAnswers, setSubmittedAnswers] = useState({});
  const [secureMessage, setSecureMessage] = useState("");
  const [answerReveal, setAnswerReveal] = useState({});
  // null = กำลังตรวจสิทธิ์, true = เปิดแล้ว, string = เหตุผลที่ยังล็อก
  const [access, setAccess] = useState(null);

  useEffect(() => {
    // Switching to another Stage via a Link may reuse the same React component.
    // Reset the local run and UI state together to prevent mixing Stage scores.
    quizRunIdRef.current = null;
    previousOfficialRef.current = null;
    setIdx(0);
    setQuestions([]);
    setScore(0);
    setEarnedExp(0);
    setLastExpGain(0);
    setStreak(0);
    setMaxStreakRun(0);
    setCorrectCount(0);
    setSelected(null);
    setAnswerCorrect(false);
    setAnswered(false);
    setHintLevel(0);
    setDone(false);
    setPassed(false);
    setSaving(false);
    setSubmittingAnswer(false);
    setSubmittedAnswers({});
    setSecureMessage("");
    setAnswerReveal({});
    setAccess(null);
  }, [chapterId, stage, reviewQuestionId]);

  useEffect(() => {
    let active = true;
    ensureAuthenticated().then((user) => {
      if (!active) return;
      if (!user) { router.replace("/login"); return; }
      Promise.all([
        refreshOfficialProgress(),
        user.getIdTokenResult().then((token) => token.claims.admin === true).catch(() => false),
      ]).then(([profile, admin]) => {
        if (!active) return;
        const official = officialOf(profile);
        previousOfficialRef.current = official;
        setAccess(stageUnlocked(official, chapterId, stage, admin) ? true : stageLockReason(official, chapterId, stage));
      }).catch(() => { if (active) setAccess("โหลดสิทธิ์เข้าแบบฝึกหัดไม่สำเร็จ กรุณารีเฟรชแล้วลองอีกครั้ง"); });
    });
    return () => { active = false; };
  }, [router, chapterId, stage]);

  useEffect(() => {
    let active = true;
    loadChapterQuestions(chapterId).then((loaded) => {
      if (!active) return;
      const stageQuestions = getChapterStageQuestions(chapterId, stage, loaded);
      const selectedQuestions = reviewQuestionId
        ? stageQuestions.filter((item) => String(item.id) === String(reviewQuestionId))
        : shuffleQuestions(stageQuestions);
      setQuestions(selectedQuestions);
      if (reviewQuestionId && selectedQuestions.length === 0) {
        setSecureMessage("ไม่พบข้อที่เลือก อาจถูกนำออกจากรายการหรือไม่มีอยู่แล้ว");
      }
    }).catch((error) => { if (active) setSecureMessage(`โหลดคำถามจาก Server ไม่สำเร็จ: ${error.message}`); });
    return () => { active = false; };
  }, [chapterId, stage, reviewQuestionId]);

  const question = questions[idx];
  const accuracy = questions.length ? Math.round((correctCount / questions.length) * 100) : 0;
  const answeredCount = Math.min(questions.length, idx + (answered ? 1 : 0));
  const livePassPercent = questions.length ? Math.round((correctCount / questions.length) * 100) : 0;
  const correctNeededToPass = questions.length ? requiredCorrectForPass(questions.length, PASS_PERCENT) : 0;
  const remainingCorrectNeeded = Math.max(0, correctNeededToPass - correctCount);
  const livePassed = isStagePassed(correctCount, questions.length, PASS_PERCENT);

  async function recordAnswer(_clientCorrect, selection = null) {
    if (!question || answered || submittingAnswer) return;
    setSubmittingAnswer(true);
    setSecureMessage(secureProgressEnabled ? "กำลังตรวจคำตอบ..." : "");

    try {
      if (!secureProgressEnabled) throw new Error("ต้องเปิด NEXT_PUBLIC_SECURE_PROGRESS=true");
      if (!quizRunIdRef.current) quizRunIdRef.current = crypto.randomUUID();
      const result = await submitSecureQuizAnswer({ chapterId, stage, questionId: question.id, response: selection, runId: quizRunIdRef.current });
      const correct = Boolean(result.correct);
      const gain = Number(result.scoreGain || 0);
      const expGain = Number(result.expGain || 0);
      const previousOfficial = previousOfficialRef.current || officialOf({});
      saveOfficialToLocal(result.official);
      previousOfficialRef.current = result.official;

      setAnswerReveal(result.reveal || {});
      setLastExpGain(expGain);
      setSecureMessage("ตรวจคำตอบแล้ว ✓");

      const nextStreak = correct ? streak + 1 : 0;
      setSubmittedAnswers((current) => ({
        ...current,
        [question.id]: { questionId: question.id, response: selection },
      }));
      setSelected(selection);
      setAnswerCorrect(correct);
      setAnswered(true);
      if (correct) {
        setScore((value) => value + gain);
        setEarnedExp((value) => value + expGain);
        setCorrectCount((value) => value + 1);
        setStreak(nextStreak);
        setMaxStreakRun((value) => Math.max(value, nextStreak));
      } else {
        setStreak(0);
      }
    } catch (error) {
      console.error("Secure answer check failed", error);
      setSecureMessage(`ตรวจคำตอบไม่สำเร็จ: ${error.message}`);
    } finally {
      setSubmittingAnswer(false);
    }
  }

  async function persistRun() {
    if (saving) return;
    setSaving(true);
    const isPassed = isStagePassed(correctCount, questions.length, PASS_PERCENT);
    setPassed(isPassed);

    if (singleQuestionReview) {
      setSecureMessage("ทบทวนข้อนี้เสร็จแล้ว");
      setDone(true);
      setSaving(false);
      return;
    }

    try {
      setSecureMessage("กำลังให้ Server สรุปผล Stage...");
      const result = await completeSecureQuizStage({
        chapterId,
        stage,
        runId: quizRunIdRef.current,
        answers: Object.values(submittedAnswers),
      });
      saveOfficialToLocal(result.official);
      setCorrectCount(Number(result.correctCount || 0));
      setPassed(Boolean(result.passed));

      setSecureMessage("บันทึกผลทางการโดย Server แล้ว ✓");
      setDone(true);
    } catch (error) {
      console.error("Save progress failed", error);
      setSecureMessage(`บันทึกผลไม่สำเร็จ: ${error.message}`);
    } finally {
      setSaving(false);
    }
  }

  function nextQuestion() {
    if (!answered) return;
    if (idx >= questions.length - 1) {
      persistRun();
      return;
    }
    setIdx((value) => value + 1);
    setSelected(null);
    setAnswerCorrect(false);
    setAnswered(false);
    setAnswerReveal({});
    setLastExpGain(0);
    setHintLevel(0);
  }

  if (done) {
    const nextHref = passed && stage < 3 ? `/battle?chapter=${chapterId}&stage=${stage + 1}` : "/chapter";
    return <main className="shell"><div className="frame"><section className="content resultScreen">
      <span className="eyebrow">{singleQuestionReview ? `ทบทวนข้อ · บทที่ ${chapterId}` : `CHAPTER ${chapterId} · ${stageMeta.name}`}</span>
      <h1>{singleQuestionReview ? (passed ? "ทบทวนสำเร็จ" : "ลองทบทวนอีกครั้ง") : (passed ? "Stage Passed!" : "Not Yet — Try Again")}</h1>
      <div className="resultMetrics">
        <div className="metric"><b>{correctCount}/{questions.length}</b><span>{singleQuestionReview ? "ข้อนี้" : "Correct"}</span></div>
        <div className="metric"><b>{accuracy}%</b><span>{singleQuestionReview ? "ผลข้อนี้" : "Accuracy"}</span></div>
        {!singleQuestionReview && <div className="metric"><b>{passed ? "PASS" : "RETRY"}</b><span>Pass ≥ 70%</span></div>}
        <div className="metric"><b>+{earnedExp}</b><span>EXP ที่ได้รับจริงรอบนี้</span></div>
      </div>
      <p>{singleQuestionReview
        ? (passed ? "ตอบถูกแล้ว ระบบนำข้อนี้ออกจาก Mistake Notebook" : "ยังตอบไม่ถูก ข้อนี้ยังอยู่ใน Mistake Notebook")
        : (passed ? `ผ่านเกณฑ์ ${PASS_PERCENT}% — ความก้าวหน้าถูกบันทึกแล้ว` : `ยังไม่ถึง ${PASS_PERCENT}% ข้อที่ผิดถูกเก็บไว้ใน Mistake Notebook`)}</p>
      <div className="row centerRow">
        {singleQuestionReview && !passed && <button className="btn primary" onClick={() => window.location.reload()}><ButtonIcon name="refresh" /> ลองข้อนี้อีกครั้ง</button>}
        {!singleQuestionReview && passed && stage < 3 && <Link className="btn primary" href={nextHref}><ButtonIcon name="target" /> Next: {STAGES[stage+1].name}</Link>}
        {!singleQuestionReview && passed && stage === 3 && <Link className="btn primary" href={`/code-challenge?chapter=${chapterId}`}><ButtonIcon name="code" /> Next: Code Challenge →</Link>}
       {!singleQuestionReview && !passed && (
  <button
    className="btn primary"
    onClick={() => window.location.reload()}
  >
    <ButtonIcon name="refresh" /> Try Again
  </button>
)}
        <Link className="btn" href="/review"><ButtonIcon name="notebook" /> {singleQuestionReview ? "กลับไป Mistake Notebook" : "Mistake Notebook"}</Link>
        <Link className="btn" href="/chapter"><ButtonIcon name="back" /> Back to Chapter</Link>
      </div>
    </section></div></main>;
  }

  if (typeof access === "string") return <main className="shell"><div className="frame"><section className="content resultScreen">
    <span className="eyebrow">CHAPTER {chapterId} · {stageMeta.name}</span>
    <h1>Locked</h1>
    <p>{access}</p>
    <div className="row centerRow"><Link className="btn primary" href="/chapter"><ButtonIcon name="back" /> Back to Learning Path</Link></div>
  </section></div></main>;

  if (singleQuestionReview && questions.length === 0 && secureMessage) return <main className="shell"><div className="frame"><section className="content resultScreen"><h1>เปิดข้อทบทวนไม่ได้</h1><p>{secureMessage}</p><div className="row centerRow"><Link className="btn" href="/review"><ButtonIcon name="back" /> กลับไป Mistake Notebook</Link></div></section></div></main>;
  if (!question || access === null) return <main className="shell"><div className="frame"><section className="content"><p>{secureMessage || "กำลังโหลดคำถาม..."}</p></section></div></main>;

  const isCorrect = answered && answerCorrect;
  return <main className="shell"><div className="frame">
    <header className="pageToolbar practiceHud">
      <div className="pageTitle"><ButtonIcon name="code" className="brandIcon" /> {singleQuestionReview ? `ทบทวนข้อที่เลือก · บทที่ ${chapterId}` : `CH ${chapterId} · ${stageMeta.name}`}</div>
      <div className="stats practiceHudStats" aria-label="สถานะการทำแบบฝึกหัด">
        <span className="pill practiceHudMetric" title="ข้อที่กำลังทำ"><ButtonIcon name="question" className="hudIcon" /><span className="practiceHudLabel">ข้อ</span><b>{idx+1}/{questions.length}</b></span>
        <span className="pill practiceHudMetric" title="คะแนนสะสมจากคำตอบที่ถูก"><ButtonIcon name="star" className="hudIcon" /><span className="practiceHudLabel">คะแนน</span><b>{score}</b></span>
        <span className="pill practiceHudMetric" title="จำนวนข้อที่ตอบถูกติดต่อกัน"><ButtonIcon name="flame" className="hudIcon" /><span className="practiceHudLabel">ต่อเนื่อง</span><b>{streak}</b></span>
        <span className="pill practiceHudMetric" title="จำนวนข้อที่ตอบถูกทั้งหมด"><ButtonIcon name="check" className="hudIcon" /><span className="practiceHudLabel">ตอบถูก</span><b>{correctCount}</b></span>
        <Link className="btn" href="/chapter"><ButtonIcon name="back" /> ออก</Link>
      </div>
    </header>
    <section className="content practiceLayout">
      <div className="panel practiceProgress">
        <div><span className="eyebrow">{singleQuestionReview ? "ทบทวนจาก Mistake Notebook" : stageMeta.detail}</span><b>ข้อ {idx+1} จาก {questions.length}</b></div>
        <div className="progress"><div style={{width:`${((idx + (answered?1:0))/questions.length)*100}%`}} /></div>
        <small>{singleQuestionReview ? "กำลังทำเฉพาะข้อที่เลือก · ผลนี้ไม่สรุปการผ่านทั้ง Stage" : `ความคืบหน้า ${answeredCount}/${questions.length} ข้อ · กดดูคำใบ้ได้ 3 ระดับ (คะแนนข้อนั้นลดลงเล็กน้อย)`}</small>

        {singleQuestionReview ? <div className={`passScoreCard ${livePassed ? "isPassed" : "isPending"}`}>
          <div className="passScoreTop"><div><span className="passScoreLabel">ผลการทบทวนข้อนี้</span><b>{answered ? (isCorrect ? "ตอบถูกแล้ว" : "ยังตอบไม่ถูก") : "ตอบคำถามเพื่อดูผล"}</b></div></div>
        </div> : <div className={`passScoreCard ${livePassed ? "isPassed" : "isPending"}`}>
          <div className="passScoreTop">
            <div>
              <span className="passScoreLabel">คะแนนสะสมเพื่อผ่าน Stage</span>
              <b>{correctCount}/{questions.length} ข้อถูก · {livePassPercent}%</b>
            </div>
            <span className={`passScoreStatus ${livePassed ? "passed" : "pending"}`}>
              {livePassed ? "ผ่านเกณฑ์แล้ว ✓" : `ผ่านที่ ${PASS_PERCENT}%`}
            </span>
          </div>
          <div className="passScoreTrack" role="progressbar" aria-label="คะแนนสะสมเพื่อผ่าน Stage" aria-valuemin="0" aria-valuemax="100" aria-valuenow={livePassPercent}>
            <div className="passScoreFill" style={{width:`${Math.min(100, livePassPercent)}%`}} />
            <span className="passScoreThreshold" style={{left:`${PASS_PERCENT}%`}} aria-hidden="true" />
          </div>
          <div className="passScoreScale"><span>0%</span><span className="passScoreThresholdText" style={{left:`${PASS_PERCENT}%`}}>{PASS_PERCENT}% ผ่าน</span><span>100%</span></div>
          <small className="passScoreHint">
            {livePassed
              ? `ตอนนี้ผ่านเกณฑ์แล้ว จบแบบฝึกหัดเพื่อบันทึกผล หรือเลือกทำขั้นตอนอื่นได้ตามต้องการ`
              : `ต้องตอบถูกอย่างน้อย ${correctNeededToPass} จาก ${questions.length} ข้อ${remainingCorrectNeeded ? ` · ต้องถูกเพิ่มอีก ${remainingCorrectNeeded} ข้อ` : ""}`}
          </small>
        </div>}
      </div>

      <div className="panel question learningQuestion">
        <div className="questionMeta"><span>{question.skill}</span><span>{question.difficulty}</span><span>{getQuestionFormatLabel(question)}</span><span>+{question.exp} EXP</span></div>
        <h2>{question.question}</h2>
        {question.code && <div className="code">{question.code}</div>}
        {!answered && <div className="hintLadder compact"><div className="row">{[1,2,3].map((level)=><button className="btn" key={level} onClick={()=>setHintLevel(Math.max(hintLevel,level))}><ButtonIcon name="lightbulb" /> Hint {level}</button>)}</div>{buildHintLevels(question).slice(0,hintLevel).map((hint,index)=><div className="hintBox" key={index}><b>Hint {index+1}:</b> {hint}</div>)}</div>}

        <MixedQuestionInteraction
          key={`${chapterId}-${question.id}`}
          question={question}
          answered={answered || submittingAnswer}
          selected={selected}
          correctChoiceIndex={answerReveal.correctChoiceIndex}
          onResult={recordAnswer}
        />

        {secureMessage && <p className="leaderboardHint" role="status">{secureMessage}</p>}

        {answered && <div className={`answerFeedback ${isCorrect ? "correctFeedback" : "wrongFeedback"}`}>
          <h3>{isCorrect ? "ถูกต้อง ✓" : "ยังไม่ถูกต้อง"}</h3>
          {isCorrect && stage === 1 ? <>
            <p className="foundationCorrectAnswer"><b>คำตอบที่ตรงกับโจทย์:</b> {answerReveal.answerText || answerReveal.expectedOutput || "คำตอบของคุณตรงตามเงื่อนไขของโจทย์"}</p>
            <div className="answerExplanation foundationCorrectExplanation">
              <b>เหตุผลที่ตอบถูก</b>
              <p>{answerReveal.explanation || "คำตอบนี้ตรงกับหลักการและเงื่อนไขที่โจทย์กำหนด"}</p>
            </div>
          </> : <>
            {!isCorrect && <p><b>คำตอบที่ถูก:</b> {answerReveal.answerText || "ดูจากคำอธิบายด้านล่าง"}</p>}
            <div className="answerExplanation">
              <b>คำอธิบาย</b>
              <p>{answerReveal.explanation}</p>
            </div>
          </>}
          {isCorrect && <p className="expAwardMessage">{lastExpGain > 0 ? `+${lastExpGain} EXP ได้รับแล้ว` : "ข้อนี้เคยได้รับ EXP แล้ว · ไม่บวกซ้ำ"}</p>}
          {!isCorrect && <small>เก็บข้อนี้ไว้ใน Mistake Notebook แล้ว</small>}
        </div>}
        {answered && answerReveal.expectedOutput !== null && answerReveal.expectedOutput !== undefined && <div className="outputReveal">
          <b>Expected Output</b>
          <pre>{String(answerReveal.expectedOutput)}</pre>
        </div>}
        {answered && <div className="nextRow"><button className="btn primary" disabled={saving} onClick={nextQuestion}><ButtonIcon name="check" /> {idx === questions.length-1 ? (saving ? "Saving..." : "View Result") : "Next Question →"}</button></div>}
      </div>
    </section>
  </div></main>;
}

// key ผูกกับ chapter+stage เพื่อให้เปลี่ยน Query String แล้ว React สร้าง BattleContent ใหม่ทั้งก้อน
// (Next.js ทำ Soft Navigation ไม่ remount ให้เอง ทำให้ state เดิมอย่าง done/idx/correctCount ค้าง
//  แล้วหน้าสรุปผลของ Stage ก่อนจะโชว์ค้างจนต้องกด NEXT สองครั้ง)
function BattleRun() {
  const params = useSearchParams();
  const runKey = `${params.get("chapter") || "1"}-${params.get("stage") || "1"}`;
  return <BattleContent key={runKey} />;
}

export default function Battle(){return <Suspense fallback={<main className="shell"><p>กำลังโหลด...</p></main>}><BattleRun /></Suspense>;}
