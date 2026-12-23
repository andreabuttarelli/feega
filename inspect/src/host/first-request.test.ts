import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Prefs } from '../messages';
import { AcpId } from './ai/acp-agents';
import { designPrefsFor, readFirstRequest, takeFirstRequest, writeFirstRequest } from './first-request';

describe('first request', () => {
  it('is read once and then gone', () => {
    const root = mkdtempSync(join(tmpdir(), 'first-request-'));
    writeFirstRequest(root, { agent: AcpId.Claude, request: 'a bakery', prompt: 'build it' });

    expect(readFirstRequest(root)?.prompt).toBe('build it');
    expect(takeFirstRequest(root)?.prompt).toBe('build it');
    expect(takeFirstRequest(root)).toBeNull();
  });

  it('opens a new project on the design view with desktop and phone frames', () => {
    expect(designPrefsFor(undefined)).toMatchObject({ editorMode: 'design', pageMode: 'canvas' });
  });

  it('leaves the saved view of a project that already has one', () => {
    expect(designPrefsFor({ size: 'full', custom: null, barClosed: false, editorMode: 'flows' } as Prefs)).toBeNull();
  });
});
