import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Framework } from './run-plan';
import { PreviewBase, PREVIEW_BASE, previewBaseOf } from './preview-base';

const PREVIEW = 'https://oh.feega.app/preview/{port}/';

test('every framework has a row', () => {
  assert.deepEqual(Object.keys(PREVIEW_BASE).sort(), Object.values(Framework).sort());
});

test('a Vite app is served under the preview path of its port', () => {
  assert.equal(previewBaseOf(Framework.Vite, 5173, PREVIEW), '/preview/5173/');
});

test('a Vite app also gets its router to follow the base', () => {
  assert.equal(PREVIEW_BASE[Framework.Vite], PreviewBase.LauncherRouter);
});

test('a Vite app outside a browser VM keeps its own root', () => {
  assert.equal(previewBaseOf(Framework.Vite, 5173, undefined), null);
});

test('a SvelteKit app sets its base in its own config, not in the launcher', () => {
  assert.equal(PREVIEW_BASE[Framework.SvelteKit], PreviewBase.KitConfig);
  assert.equal(previewBaseOf(Framework.SvelteKit, 5173, PREVIEW), null);
});

test('a framework without a base keeps the root', () => {
  assert.equal(previewBaseOf(Framework.Next, 3000, PREVIEW), null);
  assert.equal(PREVIEW_BASE[Framework.ReactRouter], PreviewBase.None);
});
