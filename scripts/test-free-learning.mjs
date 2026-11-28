import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const rules = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../lib/unlock-rules.js', import.meta.url))).toString('base64'));
for (let chapter = 1; chapter <= 6; chapter++) {
  assert(rules.chapterUnlocked({}, chapter));
  for (let stage = 1; stage <= 3; stage++) assert(rules.stageUnlocked({}, chapter, stage));
  for (const kind of ['code', 'debug', 'final']) {
    assert(rules.missionStepUnlocked({}, kind, chapter));
    assert(rules.missionUnlocked({}, { id: 'later-mission', chapterId: chapter }, kind, [{ id: 'earlier-mission', chapterId: chapter }]));
  }
}
assert(!rules.stageUnlocked({}, 1, 4));
assert(!rules.chapterUnlocked({}, -1));
assert(!rules.missionUnlocked({}, null, 'code'));
assert(!rules.missionStepUnlocked({}, 'unknown', 1));
let official = rules.recordStagePass({}, 4, 3);
assert.deepEqual(rules.completedStagesOf(official, 4), [3]);
assert.equal(official.stageProgress.ch4, 0);
official = { ...official, ...rules.recordStagePass(official, 4, 1) };
assert.equal(official.stageProgress.ch4, 1);
assert.deepEqual(rules.completedStagesOf(official, 4), [1, 3]);
official = { ...official, ...rules.recordStagePass(official, 4, 2) };
assert.equal(official.stageProgress.ch4, 3);
assert.deepEqual(rules.completedStagesOf({ stageProgress: { ch2: 2 } }, 2), [1, 2]);
assert.deepEqual(rules.completedStagesOf(rules.recordStagePass({ stageProgress: { ch2: 2 } }, 2, 3), 2), [1, 2, 3]);
assert.deepEqual(rules.completedStagesOf(rules.recordStagePass(official, 4, 3), 4), [1, 2, 3]);
console.log('Free-order access, per-stage completion, replay, and legacy progress checks passed');
