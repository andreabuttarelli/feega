import { describe, expect, it } from 'vitest';
import { DiffAction, Kind, type DiffRow } from '@feega/live-edit/import-kinds';
import { appliedLabel, applyLabel, connectLabel, connectedLabel, keysOf } from './figma-import-copy';

const row = (name: string, action: DiffAction, mode?: string): DiffRow => ({ name, kind: Kind.Color, mode, figma: '#fff', code: null, action });

describe('figma import copy', () => {
  it('names the team the connection is for', () => {
    expect(connectLabel('Acme')).toBe('Connect Figma for Acme');
  });

  it('shows who connected it', () => {
    expect(connectedLabel('Ada')).toBe('Connected by Ada');
  });

  it('selects every row that changes something and none that is skipped', () => {
    expect(keysOf([row('--a', DiffAction.Add), row('--b', DiffAction.Skip), row('--c', DiffAction.Update, 'Dark')])).toEqual(['--a|', '--c|Dark']);
  });

  it('counts the tokens to apply', () => {
    expect(applyLabel(1)).toBe('Apply 1 token');
    expect(applyLabel(3)).toBe('Apply 3 tokens');
    expect(appliedLabel(3)).toContain('3 tokens');
  });
});
