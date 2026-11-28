"use client";


// ตัดคอมเมนต์ออกก่อน แล้วนับว่าโค้ดเรียก input() กี่ครั้ง
export function countStdin(source = "") {
  const code = String(source).split("\n").map((line) => line.split("#")[0]).join("\n");
  return (code.match(/input\s*\(/g) || []).length;
}

export function needsStdin(source = "") {
  return countStdin(source) > 0;
}

export function StdinDialog({ value, onChange, onCancel, onRun, grading = false, code = "", expected = "" }) {
  const times = countStdin(code);
  const lines = String(value).split("\n").filter((line, index, all) => line.trim() || index < all.length - 1).length;
  const target = String(expected ?? "").trim();
  const enough = times === 0 || lines >= times;

  return <div className="modalOverlay" role="dialog" aria-modal="true" aria-label="ใส่ Input ก่อนรันโค้ด" onClick={onCancel}>
    <div className="modalCard" onClick={(event) => event.stopPropagation()}>
      <b>{grading ? "ส่งตรวจ — ใส่ค่าที่จะป้อนให้ input()" : "ใส่ค่าที่จะป้อนให้ input()"}</b>
      <p>{grading ? "โปรแกรมจะรันด้วยค่าที่พิมพ์ตรงนี้ แล้วเทียบกับ Expected Output ถ้าตรงถือว่าผ่าน" : "รันดูเฉย ๆ ไม่คิดคะแนน พิมพ์ค่าที่อยากลองได้เลย"}</p>

      {times > 0 && <div className="stdinHint">
        <span>โค้ดของคุณเรียก <code>input()</code> {times} ครั้ง ต้องพิมพ์ {times} บรรทัด</span>
        {target && <span>ผลลัพธ์ที่ต้องได้คือ <code>{target}</code> ลองดูว่าต้องป้อนอะไรถึงจะออกมาแบบนั้น</span>}
      </div>}

      <textarea
        className="stdinInput"
        autoFocus
        spellCheck={false}
        rows={Math.min(6, Math.max(3, times || 3))}
        value={value}
        placeholder={times > 1 ? "หนึ่งค่าต่อหนึ่งบรรทัด" : "พิมพ์ค่าที่จะป้อน"}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel();
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) onRun();
        }}
      />

      {times > 0 && <small className={`stdinCount ${enough ? "stdinCountOk" : "stdinCountWarn"}`}>
        {enough ? `พิมพ์ครบ ${times} บรรทัดแล้ว` : `ตอนนี้พิมพ์ ${lines} บรรทัด ยังขาดอีก ${times - lines} บรรทัด`}
      </small>}

      <div className="editorActions">
        <button className="btn primary" onClick={onRun}>{grading ? "รันและส่งตรวจ" : "รันโค้ด"}</button>
        <button className="btn" onClick={onCancel}>ยกเลิก</button>
      </div>
      <small className="modalHint">Ctrl+Enter เพื่อรัน · Esc เพื่อปิด</small>
    </div>
  </div>;
}
