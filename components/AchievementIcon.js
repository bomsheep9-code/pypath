const symbols = {
  "First Step": <><path d="M8 17V9l8-4 8 4v8l-8 5z" /><path d="m12 13 3 3 5-6M10 21l-2 8 8-4 8 4-2-8" /></>,
  "Combo Learner": <><path d="M18 3c2 7-3 8-1 13l4-5c5 6 6 10 3 14-4 6-14 5-16-1-2-5 1-9 5-13l1 7c4-4 0-8 4-15Z" /><path d="M16 20c-4 4-3 8 0 8s5-4 0-8Z" /></>,
  "3-Day Learner": <><rect x="5" y="7" width="22" height="22" rx="4" /><path d="M10 3v8M22 3v8M5 14h22m-17 7 4 4 8-7" /></>,
  "Quiz Finisher": <><path d="M16 8C12 5 7 5 3 7v20c5-2 9-2 13 1 4-3 8-3 13-1V7c-4-2-9-2-13 1Zm0 0v20" /><path d="m20 15 2 2 4-5M7 13h5M7 18h5" /></>,
  "Code Runner": <><rect x="3" y="5" width="26" height="21" rx="3" /><path d="m12 12-4 4 4 4m8-8 4 4-4 4M11 30h10M16 26v4" /></>,
  "Bug Hunter": <><rect x="10" y="10" width="12" height="17" rx="6" /><path d="M13 10V7h6v3m-3 5v12M5 13l5 3m12 0 5-3M4 21h6m12 0h6M7 29l5-4m8 0 5 4M12 3l2 4m6-4-2 4" /></>,
  "Final Coder": <><path d="m4 9 5 5 7-9 7 9 5-5-3 17H7ZM9 30h14" /><path d="m12 19 3 3 6-6" /></>,
  "Python Path Complete": <><path d="M9 4h14v11c0 7-14 7-14 0ZM9 7H4v5c0 4 3 6 7 6M23 7h5v5c0 4-3 6-7 6M16 21v6M10 29h12" /><path d="m13 11 2 2 4-4" /></>,
};

export default function AchievementIcon({ name, compact = false }) {
  return <span className={`achievementEmblem${compact ? " isCompact" : ""}`} aria-hidden="true">
    <svg width="36" height="36" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{symbols[name] || symbols["First Step"]}</svg>
  </span>;
}
