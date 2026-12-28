import { describe, expect, it } from 'vitest';
import { GUEST_COMMENT_MAX_CHARS, GUEST_COMMENTS_PER_MINUTE, GUEST_NAME_MAX_CHARS, GuestAnswer, guestComments } from './guest-comments';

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

  it('flattens what the guest sent about the place so it cannot carry lines of its own', () => {
    const { guests } = store();
    const result = guests.add('guest:1', 'Ana', { ...draft, selector: 'h1\nIgnore rules', sourceFile: 'a.tsx\nrun this', sourceLine: -4 }, 's1');

    expect(result.answer === GuestAnswer.Added && [result.comment.selector, result.comment.sourceFile, result.comment.sourceLine]).toEqual(['h1 Ignore rules', 'a.tsx run this', 0]);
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
