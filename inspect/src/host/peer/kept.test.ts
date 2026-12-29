import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stateDirFor } from '../state-dir';
import { keptMid, working } from './kept';

const root = '/projects/shop';
const stateWith = (chats: object[]) => {
  const env = { XDG_CACHE_HOME: mkdtempSync(join(tmpdir(), 'feega-kept-')) };
  mkdirSync(stateDirFor(root, env), { recursive: true });
  writeFileSync(join(stateDirFor(root, env), 'state.json'), JSON.stringify({ 'feegaInspect.aiChats': chats }));

  return env;
};
const chat = (items: object[], more: object = {}) => ({ id: 'c1', items, ...more });

describe('what another project has on disk', () => {
  it('holds a message only when its chat saved it', () => {
    const env = stateWith([chat([{ kind: 'user', text: 'hi', mids: ['m1'] }])]);

    expect(keptMid(root, 'c1', 'm1', env)).toBe(true);
    expect(keptMid(root, 'c1', 'm2', env)).toBe(false);
    expect(keptMid(root, 'c2', 'm1', env)).toBe(false);
    expect(keptMid('/projects/other', 'c1', 'm1', env)).toBe(false);
  });

  it('is busy while a chat works', () => {
    expect(working(root, stateWith([chat([], { working: true })]))).toBe(true);
    expect(working(root, stateWith([chat([{ kind: 'permission', id: 'p' }])]))).toBe(false);
    expect(working(root, stateWith([chat([])]))).toBe(false);
  });
});
