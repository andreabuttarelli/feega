import { describe, expect, it } from 'vitest';
import { Screen, headingOf, screenOf, secretLine, type Base } from './dialog-model';

const base: Base = { title: 'this site needs its keys', lead: 'They live in a file called .env, next to your code.' };

const state = (over: Partial<Parameters<typeof screenOf>[0]> = {}) => ({ starting: false, view: null, hasFile: false, missing: 0, ...over });

describe('which screen the dialog shows', () => {
  it('starts on the drop area', () => {
    expect(screenOf(state())).toBe(Screen.Drop);
  });

  it('shows the found keys once a file is read and nothing is missing', () => {
    expect(screenOf(state({ hasFile: true }))).toBe(Screen.Ready);
  });

  it('shows only the missing keys when the file lacks needed ones', () => {
    expect(screenOf(state({ hasFile: true, missing: 1 }))).toBe(Screen.Left);
  });

  it('lets type them in, ask a teammate and ask your agent replace the content', () => {
    expect(screenOf(state({ view: Screen.Typing }))).toBe(Screen.Typing);
    expect(screenOf(state({ view: Screen.Team, hasFile: true }))).toBe(Screen.Team);
    expect(screenOf(state({ view: Screen.Agent }))).toBe(Screen.Agent);
  });

  it('shows the site starting over everything else', () => {
    expect(screenOf(state({ starting: true, view: Screen.Agent, hasFile: true }))).toBe(Screen.Starting);
  });
});

describe('the screens of a site that already has keys', () => {
  it('shows the list of keys, and what a dropped file would change once one is read', () => {
    expect(screenOf(state({ managing: true }))).toBe(Screen.Manage);
    expect(screenOf(state({ managing: true, hasFile: true }))).toBe(Screen.Replace);
  });

  it('still shows the site starting over everything else', () => {
    expect(screenOf(state({ managing: true, starting: true }))).toBe(Screen.Starting);
  });

  it('titles the list this site\'s keys', () => {
    expect(headingOf(Screen.Manage, 0, base).title).toBe("this site's keys");
  });
});

describe('what the title says', () => {
  it.each([
    [Screen.Drop, 0, 'this site needs its keys'],
    [Screen.Ready, 0, 'found them'],
    [Screen.Left, 1, 'one key left'],
    [Screen.Left, 3, '3 keys left'],
    [Screen.Left, 0, 'found them'],
    [Screen.Typing, 2, 'type them in'],
    [Screen.Team, 0, 'ask a teammate'],
    [Screen.Agent, 0, 'ask your agent'],
    [Screen.Starting, 0, 'starting your site']
  ])('%s with %i left is "%s"', (screen, left, title) => {
    expect(headingOf(screen, left, base).title).toBe(title);
  });

  it('keeps the lead of the alert on the drop area', () => {
    expect(headingOf(Screen.Drop, 0, base).lead).toBe(base.lead);
  });
});

describe('the closed row of secret keys', () => {
  it('counts the ones left out and says the site starts without them', () => {
    expect(secretLine({ left: 2, added: 0, needed: false })).toEqual({ title: '2 secret keys left out', text: 'Your site starts without them.' });
    expect(secretLine({ left: 1, added: 0, needed: false }).title).toBe('1 secret key left out');
  });

  it('says so when one secret key is what stops the site and is listed above', () => {
    expect(secretLine({ left: 1, added: 0, needed: true }).text).toBe('The secret key your site needs is listed above.');
  });

  it('counts the ones switched on', () => {
    expect(secretLine({ left: 0, added: 2, needed: false }).title).toBe('2 secret keys added');
  });
});
