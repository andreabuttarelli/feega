import { test } from 'vitest';
import assert from 'node:assert/strict';
// @ts-expect-error plain module shared with the runner
import { cellOf, summaryOf } from './cloud-matrix-summary.mjs';

const READY = { state: 'ready', readyAt: 12.4, editor: true, app: true, styled: true, home: true, log: '' };

test('a cell that renders styled with its home shown is a pass with its time', () => {
  assert.equal(cellOf(READY), 'pass 12s');
});

test('a cell that is ready but unstyled or without its home says what is missing', () => {
  assert.equal(cellOf({ ...READY, styled: false }), 'ready, unstyled 12s');
  assert.equal(cellOf({ ...READY, home: false }), 'ready, home missing 12s');
  assert.equal(cellOf({ ...READY, app: false }), 'ready, app blank 12s');
  assert.equal(cellOf({ ...READY, editor: false }), 'ready, editor blank 12s');
});

test('a failed or timed out open is a fail with the state', () => {
  assert.equal(cellOf({ ...READY, state: 'failed' }), 'fail failed');
  assert.equal(cellOf({ ...READY, state: 'timeout' }), 'fail timeout');
});

test('a run that never started is shown as not run', () => {
  assert.equal(cellOf(undefined), 'not run');
});

test('the table has one row per repo with its classes and the last log line of a failure', () => {
  const rows = [
    { repo: 'a/b', classes: ['pnpm', 'next'], results: { cold: READY, warm: READY } },
    { repo: 'c/d', classes: ['qwik'], results: { cold: { ...READY, state: 'failed', log: 'one\ntwo\npnpm: not available' } } }
  ];

  const lines = summaryOf(rows).split('\n');

  assert.equal(lines[0], '| repo | classes | cold | warm | last log line |');
  assert.equal(lines[2], '| a/b | pnpm, next | pass 12s | pass 12s |  |');
  assert.equal(lines[3], '| c/d | qwik | fail failed | not run | pnpm: not available |');
});
