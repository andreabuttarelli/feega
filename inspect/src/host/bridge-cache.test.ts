import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { freshBridge } from '../../launcher/own-plugin.mjs';

it('gives a changed bridge a new plugin name, so Vite asks browsers for it again', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
  writeFileSync(join(dir, 'bridge.js'), 'export const a = 1;');
  writeFileSync(join(dir, 'page-room.js'), 'export const room = 1;');
  const before = freshBridge(dir).name;

  expect(freshBridge(dir).name).toBe(before);

  writeFileSync(join(dir, 'page-room.js'), 'export const room = 2;');

  expect(freshBridge(dir).name).not.toBe(before);
});
