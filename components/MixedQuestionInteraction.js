"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const MATCH_LINE_COLORS = ["#67c1ff", "#ffb454", "#7ee787", "#ff7fa2"];

export default function MixedQuestionInteraction({ question, answered = false, selected = null, correctChoiceIndex = null, onResult }) {
  const type = question?.responseType || "choice";
  if (!question) return null;
  if (type === "fill_blank") return <FillBlank question={question} answered={answered} onResult={onResult} />;
  if (type === "output") return <OutputAnswer question={question} answered={answered} onResult={onResult} />;
  if (type === "code_order") return <CodeOrder question={question} answered={answered} onResult={onResult} />;
  if (type === "matching") return <MatchingQuestion question={question} answered={answered} onResult={onResult} />;
  return <ChoiceQuestion question={question} answered={answered} selected={selected} correctChoiceIndex={correctChoiceIndex} onResult={onResult} />;
}

function ChoiceQuestion({ question, answered, selected, correctChoiceIndex, onResult }) {
  const choices = Array.isArray(question.choices) ? question.choices : [];
  return <div className="choices">
    {choices.map((choice, index) => {
      let stateClass = "";
      if (answered && index === correctChoiceIndex) stateClass = "correctChoice";
      else if (answered && index === selected) stateClass = "wrongChoice";
      return <button
        type="button"
        key={`${index}-${choice}`}
        className={`choice ${stateClass}`}
        disabled={answered}
        onClick={() => onResult?.(null, index)}
      ><b>{String.fromCharCode(65 + index)}.</b> {choice}</button>;
    })}
  </div>;
}

function FillBlank({ question, answered, onResult }) {
  const [value, setValue] = useState("");
  function submit(event) {
    event.preventDefault();
    if (answered || !value.trim()) return;
    onResult?.(null, value);
  }
  return <form className="responseBox" onSubmit={submit}>
    <label htmlFor={`mixed-blank-${question.id}`}><b>เติมคำที่หายไป</b><span>พิมพ์เฉพาะส่วนที่หายไป เช่น <code>input</code>, <code>==</code>, <code>break</code></span></label>
    <div className="responseRow"><input id={`mixed-blank-${question.id}`} className="answerInput" value={value} disabled={answered} onChange={(event)=>setValue(event.target.value)} placeholder="คำตอบ..." autoComplete="off" /><button className="btn primary" disabled={answered || !value.trim()} type="submit">ตรวจคำตอบ</button></div>
  </form>;
}

function OutputAnswer({ question, answered, onResult }) {
  const [value, setValue] = useState("");
  function submit(event) {
    event.preventDefault();
    if (answered || !value.trim()) return;
    onResult?.(null, value);
  }
  return <form className="responseBox" onSubmit={submit}>
    <label htmlFor={`mixed-output-${question.id}`}><b>พิมพ์ Output</b><span>ถ้ามีหลายบรรทัด ให้ขึ้นบรรทัดใหม่ตามที่ Python แสดงจริง</span></label>
    <textarea id={`mixed-output-${question.id}`} className="outputInput" rows="4" value={value} disabled={answered} onChange={(event)=>setValue(event.target.value)} placeholder={'ตัวอย่าง:\nHello\nWorld'} spellCheck="false" />
    <div className="responseActions"><button className="btn primary" disabled={answered || !value.trim()} type="submit">ตรวจ Output</button></div>
  </form>;
}

function shuffledLines(lines = []) {
  if (lines.length < 2) return [...lines];
  if (lines.length === 2) return [lines[1], lines[0]];
  return [...lines.slice(1), lines[0]];
}

function CodeOrder({ question, answered, onResult }) {
  const publicLines = question.codeLines || [];
  const [lines, setLines] = useState(() => [...publicLines]);
  const dragRef = useRef(null);
  const [dragIndex, setDragIndex] = useState(null);
  function finishDrag(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragIndex(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function dragMove(event) {
    const drag = dragRef.current;
    if (answered || !drag || drag.pointerId !== event.pointerId) return;
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-code-order-index]');
    if (!row || !event.currentTarget.contains(row)) return;
    const target = Number(row.dataset.codeOrderIndex);
    if (target === drag.index) return;
    const from = drag.index;
    setLines((current) => {
      const next = [...current];
      next.splice(target, 0, next.splice(from, 1)[0]);
      return next;
    });
    drag.index = target;
    setDragIndex(target);
  }
  function move(index, delta) {
    if (answered) return;
    const target = index + delta;
    if (target < 0 || target >= lines.length) return;
    setLines((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  function submit() {
    if (answered) return;
    onResult?.(null, lines.join("\n"));
  }
  return <div className="responseBox">
    <div className="responseLabel"><b>เรียงลำดับ Code</b><span>จับลากทั้งแถวเพื่อเรียงโค้ด หรือเลือกแถวแล้วกด ↑ ↓ บนคีย์บอร์ด</span></div>
    <ol className="codeOrderList" onPointerMove={dragMove} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}>{lines.map((line,index)=><li key={`${line}-${index}`} data-code-order-index={index} className={`codeOrderItem codeOrderDraggable ${dragIndex === index ? "isDragging" : ""}`} tabIndex={answered ? -1 : 0} aria-disabled={answered} aria-label={`บรรทัด ${index + 1}: ${line} ใช้ลูกศรขึ้นลงเพื่อย้าย`} onKeyDown={(event) => {
        if (answered || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        const target = index + (event.key === "ArrowUp" ? -1 : 1);
        const list = event.currentTarget.closest("ol");
        move(index, target - index);
        if (target >= 0 && target < lines.length) requestAnimationFrame(() => list.children[target]?.focus());
      }} onPointerDown={(event) => {
        if (answered || !event.isPrimary || event.button !== 0) return;
        const list = event.currentTarget.closest("ol");
        event.currentTarget.focus({ preventScroll: true });
        dragRef.current = { index, pointerId: event.pointerId };
        setDragIndex(index);
        list.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}>
      <span className="orderNumber">{index+1}</span><code>{line || " "}</code>
    </li>)}</ol>
    <div className="responseActions"><button type="button" className="btn" disabled={answered} onClick={()=>setLines([...publicLines])}>↺ เริ่มใหม่</button><button type="button" className="btn primary" disabled={answered} onClick={submit}>ตรวจลำดับ</button></div>
  </div>;
}

function MatchingQuestion({ question, answered, onResult }) {
  const leftOptions = question.matchLeft || [];
  const rightOptions = useMemo(() => question.matchRight || [], [question.matchRight]);
  const [activeLeft, setActiveLeft] = useState("");
  const [pairings, setPairings] = useState({});
  const [paths, setPaths] = useState([]);
  const boardRef = useRef(null);
  const leftRefs = useRef({});
  const rightRefs = useRef({});

  useEffect(() => {
    const update = () => {
      const board = boardRef.current;
      if (!board) return;
      const base = board.getBoundingClientRect();
      const next = Object.entries(pairings).map(([left, right]) => {
        const leftNode = leftRefs.current[left];
        const rightNode = rightRefs.current[right];
        if (!leftNode || !rightNode) return null;
        const a = leftNode.getBoundingClientRect();
        const b = rightNode.getBoundingClientRect();
        const x1 = a.right - base.left;
        const y1 = a.top + a.height / 2 - base.top;
        const x2 = b.left - base.left;
        const y2 = b.top + b.height / 2 - base.top;
        const bend = Math.max(28, (x2 - x1) * .45);
        const colorIndex = Math.max(0, leftOptions.indexOf(left)) % MATCH_LINE_COLORS.length;
        return { left, right, color: MATCH_LINE_COLORS[colorIndex], d: `M ${x1} ${y1} C ${x1+bend} ${y1}, ${x2-bend} ${y2}, ${x2} ${y2}` };
      }).filter(Boolean);
      setPaths(next);
    };
    const frame = requestAnimationFrame(update);
    window.addEventListener("resize", update);
    const observer = typeof ResizeObserver !== "undefined" && boardRef.current ? new ResizeObserver(update) : null;
    observer?.observe(boardRef.current);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("resize", update); observer?.disconnect(); };
  }, [pairings]);

  function pickRight(right) {
    if (!activeLeft || answered) return;
    setPairings((current) => {
      const next = { ...current };
      Object.keys(next).forEach((left) => { if (next[left] === right) delete next[left]; });
      next[activeLeft] = right;
      return next;
    });
    setActiveLeft("");
  }

  function submit() {
    if (answered || Object.keys(pairings).length !== leftOptions.length) return;
    onResult?.(null, Object.entries(pairings).map(([left,right])=>`${left}→${right}`).join(", "));
  }

  return <div className="responseBox">
    <div className="responseLabel"><b>โยงเส้นจับคู่</b><span>คลิกคำด้านซ้าย แล้วคลิกคำตอบด้านขวา เส้นจะเชื่อมให้อัตโนมัติ</span></div>
    <div className="matchBoard" ref={boardRef}>
      <svg className="matchLines" aria-hidden="true">{paths.map((path)=><path key={`${path.left}-${path.right}`} d={path.d} style={{ stroke: path.color }} />)}</svg>
      <div className="matchColumn">{leftOptions.map((left)=><button type="button" key={left} ref={(node)=>{leftRefs.current[left]=node;}} className={`matchNode leftNode ${activeLeft===left?"active":""} ${pairings[left]?"paired":""}`} disabled={answered} onClick={()=>setActiveLeft(left)}>{left}<span>●</span></button>)}</div>
      <div className="matchColumn">{rightOptions.map((right)=><button type="button" key={right} ref={(node)=>{rightRefs.current[right]=node;}} className={`matchNode rightNode ${Object.values(pairings).includes(right)?"paired":""}`} disabled={answered} onClick={()=>pickRight(right)}><span>●</span>{right}</button>)}</div>
    </div>
    <div className="matchStatus">{Object.keys(pairings).length}/{leftOptions.length} คู่ {activeLeft ? `· เลือกด้านขวาสำหรับ “${activeLeft}”` : ""}</div>
    <div className="responseActions"><button type="button" className="btn" disabled={answered || Object.keys(pairings).length===0} onClick={()=>{setPairings({});setActiveLeft("");}}>↺ ล้างการจับคู่</button><button type="button" className="btn primary" disabled={answered || Object.keys(pairings).length!==leftOptions.length} onClick={submit}>ตรวจการจับคู่</button></div>
  </div>;
}
