import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { originDue } from '../welcome/origin';
import { knownOf } from './welcome-known';

const project = () => mkdtempSync(join(tmpdir(), 'known-'));

describe('what the second question knows', () => {
  it('asks a project without an agent team, signed in or not', () => {
    const known = knownOf({ root: project(), figmaTokens: undefined });

    expect(originDue({ ...known, asked: false })).toBe(true);
  });

  it('counts the agent team of the project, not the account', () => {
    const root = project();
    mkdirSync(join(root, '.feega/agents'), { recursive: true });

    expect(knownOf({ root, figmaTokens: undefined }).team).toBe(true);
  });

  it('remembers tokens that came from Figma', () => {
    expect(knownOf({ root: project(), figmaTokens: true }).figmaTokens).toBe(true);
  });
});
