import { describe, expect, it } from 'vitest';
import { Severity } from '../webview/swarm-scenario';
import { parseAction } from './action';
import { ActionKind } from './types';

describe('parseAction', () => {
  it('reads each kind of action', () => {
    expect(parseAction({ kind: 'click', ref: 'e1' })).toEqual({ kind: ActionKind.Click, ref: 'e1' });
    expect(parseAction({ kind: 'type', ref: 'e2', text: 'a@b.co' })).toEqual({ kind: ActionKind.Type, ref: 'e2', text: 'a@b.co' });
    expect(parseAction({ kind: 'scroll', dy: 400 })).toEqual({ kind: ActionKind.Scroll, dy: 400 });
    expect(parseAction({ kind: 'go', url: '/pricing' })).toEqual({ kind: ActionKind.Go, url: '/pricing' });
    expect(parseAction({ kind: 'note', text: 'Hard', severity: 'blocker' })).toEqual({ kind: ActionKind.Note, text: 'Hard', severity: Severity.Blocker });
    expect(parseAction({ kind: 'done', success: false, summary: 'Stuck' })).toEqual({ kind: ActionKind.Done, success: false, summary: 'Stuck' });
  });

  it('treats a note without a known severity as friction', () => {
    expect(parseAction({ kind: 'note', text: 'Hmm' })).toMatchObject({ severity: Severity.Friction });
  });

  it('refuses what is incomplete or unknown', () => {
    expect(parseAction({ kind: 'click' })).toBeNull();
    expect(parseAction({ kind: 'type', ref: 'e1' })).toBeNull();
    expect(parseAction({ kind: 'scroll', dy: 'far' })).toBeNull();
    expect(parseAction({ kind: 'done', success: 'yes', summary: 'x' })).toBeNull();
    expect(parseAction({ kind: 'delete' })).toBeNull();
    expect(parseAction('click')).toBeNull();
  });
});
