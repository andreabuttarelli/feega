import { describe, expect, it } from 'vitest';
import { DiffAction, Kind, type DiffRow } from '@feega/live-edit/import-kinds';
import { FigmaStep } from '../host/figma-view';
import { ACTION_LABEL, appliedLabel, applyLabel, connectLabel, connectedLabel, flowStepOf, groupsOf, keysOf, unchangedOf } from './figma-import-copy';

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

  it('labels an unchanged row Same', () => {
    expect(ACTION_LABEL[DiffAction.Skip]).toBe('Same');
  });

  it('puts connect, file link and review on steps one, two and three', () => {
    expect([FigmaStep.SignedOut, FigmaStep.Disconnected, FigmaStep.Connected, FigmaStep.Diff, FigmaStep.Applied].map(flowStepOf)).toEqual([1, 1, 2, 3, 3]);
  });

  it('groups the rows that change by kind with their counts, in a fixed order', () => {
    const rows = [
      { ...row('--radius-md', DiffAction.Update), kind: Kind.Radius },
      row('--color-a', DiffAction.Add),
      { ...row('--font-h1', DiffAction.Add), kind: Kind.Font },
      { ...row('--text-h1', DiffAction.Add), kind: Kind.Size },
      row('--color-b', DiffAction.Skip)
    ];

    expect(groupsOf(rows).map((g) => [g.title, g.rows.length])).toEqual([['Colours', 1], ['Type', 2], ['Radius', 1]]);
  });

  it('counts the unchanged rows apart from the groups', () => {
    const rows = [row('--a', DiffAction.Add), row('--b', DiffAction.Skip), row('--c', DiffAction.Skip)];

    expect(unchangedOf(rows)).toHaveLength(2);
    expect(groupsOf(rows).flatMap((g) => g.rows)).toHaveLength(1);
  });
});
