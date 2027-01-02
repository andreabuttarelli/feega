import { expect, it } from 'vitest';
import { SideTab } from '../chat-layout';
import { EMPTY_WORK, WORK_VERSION, draftOf, workOf } from './work-memory';

const TAB = { id: 'a', kind: SideTab.Page, arg: '/about', title: 'about', pinned: true };

it('comes back as it was saved', () => {
  const work = { ...EMPTY_WORK, tabs: { tabs: [TAB], active: 'a', closed: [] }, draft: 'half a sent', chat: 'c1', chatWidth: 420, cameras: { '/about': { scale: 0.5, x: 3, y: 4 } } };

  expect(workOf(JSON.parse(JSON.stringify(work)))).toEqual(work);
});

it('drops broken fields and keeps the good ones', () => {
  const work = workOf({ v: WORK_VERSION, tabs: { tabs: 'nope' }, scroll: 'far', cameras: { '/': { scale: 0, x: 1, y: 1 }, '/ok': { scale: 1, x: 1, y: 1 } }, draft: 'hi' });

  expect(work).toEqual({ ...EMPTY_WORK, draft: 'hi', cameras: { '/ok': { scale: 1, x: 1, y: 1 } } });
});

it('keeps a project where every tab was closed with zero tabs', () => {
  const work = workOf({ v: WORK_VERSION, tabs: { tabs: [], active: '', closed: [] } });

  expect(work?.tabs).toEqual({ tabs: [], active: '', closed: [] });
});

it('ignores another version', () => {
  expect(workOf({ ...EMPTY_WORK, v: 99 })).toBeNull();
  expect(workOf(undefined)).toBeNull();
});

it('gives the unsent text only to its own chat', () => {
  const work = { ...EMPTY_WORK, chat: 'c1', draft: 'half' };

  expect(draftOf(work, 'c1')).toBe('half');
  expect(draftOf(work, 'c2')).toBe('');
  expect(draftOf({ ...work, chat: null }, null)).toBe('half');
});
