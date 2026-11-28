import { getExpProgress } from "@/lib/exp-progress";

export default function ExpProgress({ totalExp = 0, compact = false, className = "" }) {
  const xp = getExpProgress(totalExp);
  return (
    <div className={`expProgress ${compact ? "expProgressCompact" : ""} ${className}`}>
      <div className="expProgressTop">
        <span><strong>LEVEL {xp.level}</strong><small>เลเวลปัจจุบัน</small></span>
        <span className="expProgressCurrent"><b>{xp.exp.toLocaleString("en-US")}/{xp.requiredExp.toLocaleString("en-US")} EXP</b><small>เหลือ {xp.toNext.toLocaleString("en-US")} EXP ถึง Level {xp.level + 1}</small></span>
      </div>
      <div className="expProgressTrack" role="progressbar" aria-label={`EXP ของเลเวล ${xp.level}`} aria-valuemin={0} aria-valuemax={xp.requiredExp} aria-valuenow={xp.exp}>
        <div className="expProgressFill" style={{ width: `${xp.percent}%` }} />
      </div>
      {!compact && <div className="expProgressBottom"><span>EXP สะสมทั้งหมด</span><strong>{xp.totalExp.toLocaleString("en-US")} EXP</strong></div>}
    </div>
  );
}
