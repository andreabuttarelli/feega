import { describe, expect, it } from 'vitest';
import { phoneHears, phoneMaySay, refusalReason } from './phone-standing';

const line = (text: string) => ({ kind: 'added', old: null, now: 1, text });

const file = (path: string, lines = 1) => ({ path, kind: 'modified', diff: { path, added: lines, removed: 0, hunks: [{ lines: Array.from({ length: lines }, (_, at) => line(`row ${at}`)) }] } });

const run = (files: unknown[]) => ({ id: 'r1', chat: 'c1', agent: 'claude', branch: 'feega/r1', prompt: 'fix it', status: 'review', summary: 'done', plan: [], files, conflicts: [], note: null, pr: null });

const heard = (runs: unknown[]) => JSON.parse(phoneHears(JSON.stringify({ kind: 'agent-runs', runs }))!);

describe('what a phone reads of the runs in worktrees', () => {
  it('keeps the diff of a file it may read', () => {
    const [shown] = heard([run([file('src/a.ts')])]).runs;

    expect(shown.files[0].diff.hunks[0].lines).toHaveLength(1);
  });

  it('never carries the text of a private file', () => {
    const [shown] = heard([run([file('.env.local'), file('keys/id.pem'), file('src/a.ts')])]).runs;

    expect(shown.files.map((one: { path: string; diff: unknown }) => [one.path, one.diff === null])).toEqual([
      ['.env.local', true],
      ['keys/id.pem', true],
      ['src/a.ts', false]
    ]);
  });

  it('cuts a long diff and says it was cut', () => {
    const [shown] = heard([run([file('big.ts', 5000)])]).runs;

    expect(shown.files[0].diff.truncated).toBe(true);
    expect(shown.files[0].diff.hunks.flatMap((hunk: { lines: unknown[] }) => hunk.lines).length).toBeLessThan(500);
  });

  it('keeps the whole message far under the size a phone link takes', () => {
    const many = Array.from({ length: 60 }, (_, at) => file(`src/f${at}.ts`, 400));

    expect(phoneHears(JSON.stringify({ kind: 'agent-runs', runs: [run(many), run(many)] }))!.length).toBeLessThan(600_000);
  });

  it('drops what the phone does not show', () => {
    const [shown] = heard([{ ...run([]), checkout: { dir: '/Users/me/secret' }, extra: 1 }]).runs;

    expect(Object.keys(shown).sort()).toEqual(['agent', 'branch', 'chat', 'conflicts', 'files', 'id', 'note', 'plan', 'pr', 'prompt', 'status', 'summary']);
  });

  it('answers an empty list for a message with no list', () => {
    expect(JSON.parse(phoneHears('{"kind":"agent-runs"}')!).runs).toEqual([]);
  });
});

describe('what a phone may say about a run', () => {
  it('may not switch the computer to a run or back', () => {
    expect(phoneMaySay('agent-run-enter')).toBe(false);
    expect(phoneMaySay('agent-run-leave')).toBe(false);
  });
});

describe('why a phone message was refused', () => {
  it('says private for a private file', () => {
    expect(refusalReason({ kind: 'phone-file', chat: 'c', path: '.env.local', rid: 'f1' })).toBe('private');
    expect(refusalReason({ kind: 'phone-show', chat: 'c', path: 'keys/id.pem' })).toBe('private');
  });

  it('says nothing for other refusals', () => {
    expect(refusalReason({ kind: 'phone-file', chat: 'c', path: 'src/a.ts', rid: 'f1' })).toBeUndefined();
    expect(refusalReason({ kind: 'ai-send' })).toBeUndefined();
  });
});
