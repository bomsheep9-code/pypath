import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const battle = read("app/battle/page.js");
const interactions = read("components/MixedQuestionInteraction.js");
const theme = read("components/AppExperience.js");
const secure = read("lib/server/secure-game.js");
const productCss = read("app/theme-product.css");
const route = read("app/api/secure/route.js");
assert.match(battle, /<MixedQuestionInteraction\b/);
assert.doesNotMatch(battle, /function (FillBlank|MatchingQuestion|OutputAnswer|CodeOrder)\(/);
for (const type of ["FillBlank", "MatchingQuestion", "OutputAnswer", "CodeOrder", "ChoiceQuestion"]) {
  assert.match(interactions, new RegExp(`function ${type}\\(`));
}
assert.match(battle, /isStagePassed\(correctCount, questions.length, PASS_PERCENT\)/);
assert.match(secure, /isStagePassed\(correctCount, questions.length, PASS_PERCENT\)/);
assert.doesNotMatch(theme, /getSecureUserTheme|setSecureUserTheme/, "Theme picker has been removed");
assert.doesNotMatch(theme, /AudioContext|new Audio|pylearning_sound/, "Audio system has been removed");
assert.match(read("components/MissionLab.js"), /evaluateFixedDebugGoal/, "Debug compares local Python stdout with the fixed mission Output");
assert.match(read("lib\/server\/secure-game.js"), /"sampleTests"/, "Only curated sample tests are public");
assert.doesNotMatch(theme, /"classic"/);
assert.doesNotMatch(theme, /\bSTORAGE_KEY\b/);
assert.match(productCss, /\.adminHome\s+\.adminControlGrid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/, "Admin overview uses two cards");
assert.match(route, /maxDuration = 180/);
assert.match(route, /Object\.hasOwn\(secureActions, action\)/, "Only registered backend actions can be invoked");
assert.match(route, /internal.*กรุณาลองใหม่|เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่/, "Unknown internal exceptions must be masked");
assert.doesNotMatch(read("lib/server/ai-code-grader.js"), /\|\| "gemini-2\.5-flash"/, "No legacy model fallback");
assert.match(secure, /\.orderBy\(scoreField, "desc"\)/, "Leaderboard must query indexed Firestore scores");
assert.match(secure, /\.collection\("quizRewards"\)/, "EXP earned receipts must be stored separately");
assert.match(secure, /\.collection\("quizStageRuns"\)/, "Stage receipts must be stored server-side");
assert.match(secure, /verifiedCorrectCount\(questions, submitted, run\.answers\)/);
assert.match(battle, /runId: quizRunIdRef\.current/);
assert.match(read("firestore.rules"), /match \/quizStageRuns\/\{stageKey\}/);
assert.match(read("firestore.rules"), /match \/quizRewards\/\{questionKey\}/);
console.log("Source consistency checks passed");

// EXP is calculated from one shared curve: no screen should hardcode /100.
assert.doesNotMatch(read("app/page.js"), /official\.exp\}\/100/);
assert.doesNotMatch(read("app/admin/users/page.js"), /user\.exp\}\/100/);
assert.match(read("components/ExpProgress.js"), /xp\.requiredExp/);
assert.match(read("lib/exp-progress.js"), /EXP_GROWTH_PER_LEVEL = 50/);

// V8.31: no client-reported Debug output can award points.
assert.match(secure, /requireAiConfig\(\); \/\/ All three Mission types/);
assert.match(read("components/MissionLab.js"), /onClick=\{submitToAi\}/, "AI submit button must remain visible");
assert.match(read("components/MissionLab.js"), /onClick=\{runAndCheck\}/, "Local Python run must remain available");
assert.match(secure, /missionScoreAwardRef/);
assert.match(secure, /transaction\.get\(awardRef\)/);
assert.match(secure, /quizRunRef\(uid, chapterId, stage, runId\)/);
assert.match(read("app\/api\/admin\/users\/route.js"), /recursiveDelete/);
assert.match(read("firestore.rules"), /match \/missionScoreAwards\/\{missionKey\}/);
console.log("V8.31 security and cleanup consistency passed");

assert.doesNotMatch(secure, /Array\.isArray\(data\.outputs\)/, "Client outputs must not be used in official scoring");
assert.match(secure, /const results = aiGrade\.checks/);
assert.match(secure, /assertMissionUnlocked\(officialFrom\(preflight/);
assert.match(read("app/api/admin/users/route.js"), /listUsers\(1000, token\)/);
console.log("V8.31 verified-output and user pagination guards passed");

// Final Chapter Challenge uses the same server-authorized solution reveal as Code/Debug.
const missionLab = read("components/MissionLab.js");
assert.match(missionLab, /<button className="btn solutionRevealButton"/, "Final should display the solution button");
assert.doesNotMatch(missionLab, /kind !== "final" && <button className="btn solutionRevealButton"/, "Final must not hide the solution button");
assert.match(secure, /revealedFieldFor\(kind\)/, "Server must record solution reveal per mission kind");
assert.doesNotMatch(secure, /if \(kind === "final"\) fail\(403, "permission-denied", "Final Chapter/, "Final solution must not be rejected by kind");
console.log("Final Chapter solution reveal regression checks passed");
