import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const compiled = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/progressMilestones.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: compiled, exports: compiled.exports });
const { milestoneStops, snapMilestone, currentMilestoneStep } = compiled.exports;
const points = [{ id: 'proof', percent: 25, label: 'Trimis martor' }, { id: 'approval', percent: 50, label: 'Primit BT' }, { id: 'ready', percent: 100, label: 'Pregătit fișiere' }];

test('dragging allows defined points and exactly one floored midpoint per adjacent pair', () => {
  assert.deepEqual(Array.from(milestoneStops(points, [])), [0, 25, 37, 50, 75, 100]);
  assert.equal(snapMilestone(37, points, []), 37);
  assert.equal(snapMilestone(34, points, []), 37);
  assert.equal(snapMilestone(43, points, []), 37);
  assert.equal(snapMilestone(44, points, []), 50);
  for (let value = 0; value <= 100; value++) assert([0, 25, 37, 50, 75, 100].includes(snapMilestone(value, points, [])), `No free drag value at ${value}`);
});
test('excluded points are removed and midpoint intervals are recomputed between active steps', () => {
  assert.deepEqual(Array.from(milestoneStops(points, ['approval'])), [0, 25, 62, 100]);
  assert.equal(snapMilestone(50, points, ['approval']), 62);
  assert.equal(currentMilestoneStep(62, points, ['approval']).text, 'În curs: Trimis martor');
});
test('zero and completion remain reachable without adding artificial midpoints at the boundaries', () => {
  const middleOnly = points.slice(0, 2);
  assert.deepEqual(Array.from(milestoneStops(middleOnly, [])), [0, 25, 37, 50, 100]);
  assert.equal(snapMilestone(-20, middleOnly, []), 0);
  assert.equal(snapMilestone(130, middleOnly, []), 100);
  const reversed = [...points].reverse(); milestoneStops(reversed, []); assert.equal(reversed[0].id, 'ready');
});
test('current-step label distinguishes exact step, ongoing last passed step and completion', () => {
  assert.equal(currentMilestoneStep(25, points, []).text, 'Trimis martor');
  assert.equal(currentMilestoneStep(37, points, []).text, 'În curs: Trimis martor');
  assert.equal(currentMilestoneStep(50, points, []).text, 'Primit BT');
  assert.equal(currentMilestoneStep(43, points, []).text, 'În curs: Trimis martor', 'Manual percentages also have a meaningful label');
  assert.equal(currentMilestoneStep(100, points, []).tone, 'complete');
  assert.equal(currentMilestoneStep(0, points, []).tone, 'neutral');
});
test('an empty or entirely excluded definition preserves the free slider without a fictitious stage', () => {
  assert.equal(snapMilestone(43, [], []), 43);
  assert.equal(snapMilestone(43, points, points.map(point => point.id)), 43);
  assert.equal(currentMilestoneStep(43, [], []).text, 'Fără repere definite');
  assert.equal(currentMilestoneStep(43, points, points.map(point => point.id)).tone, 'neutral');
});
