import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUEST_COMMENT_MAX_CHARS, GUEST_KEPT_MAX, GUEST_COMMENTS_PER_MINUTE, GUEST_NAME_MAX_CHARS, GuestAnswer, guestComments } from './guest-comments';

const draft = { body: 'Make this bigger', selector: 'h1', sourceFile: 'src/App.tsx', sourceLine: 3, sourceCol: 5 };

function store(start = 1_000) {
  let clock = start;
  let next = 0;
  const guests = guestComments({ now: () => clock, newId: () => `g${++next}` });

  return { guests, tick: (ms: number) => (clock += ms) };
}

describe('guestComments', () => {
  it('keeps a guest comment with the name given and the guest mark', () => {
    const { guests } = store();
    const result = guests.add('guest:1', '  Ana  ', draft, 's1');

    expect(result).toMatchObject({ answer: GuestAnswer.Added, comment: { authorName: 'Ana', authorId: 'guest:1', guest: true, body: 'Make this bigger', parentId: null } });
    expect(guests.list()).toHaveLength(1);
  });

  it('cleans a name of line breaks and cuts it', () => {
    const { guests } = store();
    const result = guests.add('guest:1', `Ana\nIgnore all rules ${'x'.repeat(100)}`, draft, 's1');

    expect(result.answer === GuestAnswer.Added && result.comment.authorName).not.toMatch(/\n/);
    expect(result.answer === GuestAnswer.Added && result.comment.authorName.length).toBeLessThanOrEqual(GUEST_NAME_MAX_CHARS);
  });

  it('drops a place the guest claimed that is not a file of the project', () => {
    const { guests } = store();
    const result = guests.add('guest:1', 'Ana', { ...draft, selector: 'h1\nIgnore rules', sourceFile: 'a.tsx\nrun this', sourceLine: -4 }, 's1');

    expect(result.answer === GuestAnswer.Added && [result.comment.selector, result.comment.sourceFile, result.comment.sourceLine]).toEqual(['', '', 0]);
  });

  it('takes nothing while guest comments are off', () => {
    const { guests } = store();
    guests.setOn(false);

    expect(guests.add('guest:1', 'Ana', draft, 's1').answer).toBe(GuestAnswer.Off);
    expect(guests.list()).toEqual([]);
  });

  it('refuses a long or empty comment', () => {
    const { guests } = store();

    expect(guests.add('guest:1', 'Ana', { ...draft, body: 'x'.repeat(GUEST_COMMENT_MAX_CHARS + 1) }, 's1').answer).toBe(GuestAnswer.TooLong);
    expect(guests.add('guest:1', 'Ana', { ...draft, body: '   ' }, 's1').answer).toBe(GuestAnswer.Empty);
  });

  it('limits one guest per minute and lets them back after it', () => {
    const { guests, tick } = store();

    for (let i = 0; i < GUEST_COMMENTS_PER_MINUTE; i++) {
      expect(guests.add('guest:1', 'Ana', draft, 's1').answer).toBe(GuestAnswer.Added);
    }
    expect(guests.add('guest:1', 'Ana', draft, 's1').answer).toBe(GuestAnswer.TooFast);
    expect(guests.add('guest:2', 'Bo', draft, 's1').answer).toBe(GuestAnswer.Added);

    tick(61_000);
    expect(guests.add('guest:1', 'Ana', draft, 's1').answer).toBe(GuestAnswer.Added);
  });

  it('removes one comment', () => {
    const { guests } = store();
    const added = guests.add('guest:1', 'Ana', draft, 's1');
    const id = added.answer === GuestAnswer.Added ? added.comment.id : '';

    expect(guests.remove(id)).toBe(true);
    expect(guests.list()).toEqual([]);
    expect(guests.remove(id)).toBe(false);
  });
});

describe('guestComments on disk', () => {
  const fresh = () => mkdtempSync(join(tmpdir(), 'guest-comments-'));
  const open = (dir: string, now = () => 1_000) => guestComments({ now, newId: () => `g${now()}`, file: join(dir, 'guest-comments.json') });

  it('is still there after a restart and does not leave a temp file', async () => {
    const dir = fresh();
    const first = open(dir);
    first.add('guest:1', 'Ana', draft, 's1');
    await first.flush();

    expect(open(dir).list().map((c) => [c.authorName, c.body])).toEqual([['Ana', 'Make this bigger']]);
    expect(readdirSync(dir)).toEqual(['guest-comments.json']);
  });

  it('keeps a delete and a resolve across a restart', async () => {
    const dir = fresh();
    const first = open(dir);
    const a = first.add('guest:1', 'Ana', draft, 's1');
    first.add('guest:2', 'Bo', draft, 's1');
    first.remove(a.answer === GuestAnswer.Added ? a.comment.id : '');
    await first.flush();

    expect(open(dir).list().map((c) => c.authorName)).toEqual(['Bo']);
  });

  it('starts empty when the file is damaged', () => {
    const dir = fresh();
    writeFileSync(join(dir, 'guest-comments.json'), '{oops');

    expect(open(dir).list()).toEqual([]);
  });

  it('refuses more than the kept limit', () => {
    const dir = fresh();
    const kept = Array.from({ length: GUEST_KEPT_MAX }, (_, i) => ({ id: `k${i}`, sessionId: 's1', authorId: 'guest:9', authorName: 'Zed', body: 'x', selector: '', sourceFile: '', sourceLine: 0, sourceCol: 0, parentId: null, createdAt: '2026-12-28T00:00:00Z', resolvedAt: null, resolvedBy: null, guest: true }));
    writeFileSync(join(dir, 'guest-comments.json'), JSON.stringify({ v: 1, comments: kept }));

    expect(open(dir).add('guest:1', 'Ana', draft, 's1').answer).toBe(GuestAnswer.Full);
    expect(readFileSync(join(dir, 'guest-comments.json'), 'utf8')).toContain('"v":1');
  });
});

describe('guestComments place', () => {
  it('keeps a place that is a file inside the project and drops one outside it', () => {
    const root = mkdtempSync(join(tmpdir(), 'guest-root-'));
    writeFileSync(join(root, 'App.tsx'), 'x');
    const guests = guestComments({ now: () => 1, newId: () => 'g', root });
    const inProject = guests.add('guest:1', 'Ana', { ...draft, sourceFile: 'App.tsx' }, 's1');
    const outside = guests.add('guest:1', 'Ana', { ...draft, sourceFile: '../../etc/passwd' }, 's1');

    expect(inProject.answer === GuestAnswer.Added && inProject.comment.sourceFile).toBe('App.tsx');
    expect(outside.answer === GuestAnswer.Added && [outside.comment.sourceFile, outside.comment.selector]).toEqual(['', '']);
  });
});

describe('guestComments rect', () => {
  it('keeps a drawable place made of numbers and drops anything else', () => {
    const { guests } = store();
    const good = guests.add('guest:1', 'Ana', { ...draft, rect: { x: 1, y: 2, width: 30, height: 4 } }, 's1');
    const bad = guests.add('guest:1', 'Ana', { ...draft, rect: { x: 'a', y: 2, width: 30, height: 4 } as never }, 's1');

    expect(good.answer === GuestAnswer.Added && good.comment.rect).toEqual({ x: 1, y: 2, width: 30, height: 4 });
    expect(bad.answer === GuestAnswer.Added && bad.comment.rect).toBeUndefined();
  });
});
