import { expect, it } from 'vitest';
import { PanelMode, PanelSide } from '../chat-panels';
import { EMPTY as EMPTY_WINDOWS, open as openWindow, savedOf, withChat } from '../chat-windows';
import { SideTab } from '../chat-layout';
import { EMPTY_WORK, WORK_VERSION, draftOf, sceneOf, workOf } from './work-memory';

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

it('brings back the floating chat, the open panels and the chat windows', () => {
  const area = { x: 48, y: 0, w: 1392, h: 900 };
  const wins = savedOf(withChat(openWindow(openWindow(EMPTY_WINDOWS, 'a', area), 'b', area), 'a', 'c1'));
  const panels = { panels: [{ key: 1, chat: 'c1', mode: PanelMode.Docked, side: PanelSide.Right, at: { x: 30, y: 40 }, width: 420 }] };
  const float = { x: 30, y: 40, w: 400, h: 500, shrunk: true };
  const work = { ...EMPTY_WORK, chat: 'c1', float, wins, panels };

  expect(workOf(JSON.parse(JSON.stringify(work)))).toEqual(work);
});

it('drops broken floating chats, windows and panels', () => {
  const work = workOf({ v: WORK_VERSION, float: { x: 1 }, wins: { nope: true }, panels: { panels: 'no' } });

  expect(work).toEqual(EMPTY_WORK);
});

it('moves the old chat scene from prefs once, and lets work win when it already has one', () => {
  const area = { x: 48, y: 0, w: 1392, h: 900 };
  const oldWins = savedOf(withChat(openWindow(EMPTY_WINDOWS, 'a', area), 'a', 'c1'));
  const oldPanels = { panels: [{ key: 1, chat: 'c1', mode: PanelMode.Docked, side: PanelSide.Right, at: null }] };
  const newer = savedOf(openWindow(EMPTY_WINDOWS, 'b', area));

  expect(sceneOf(null, { chatWindows: oldWins, chatPanels: oldPanels })).toEqual({ wins: oldWins, panels: oldPanels, moved: true });
  expect(sceneOf({ ...EMPTY_WORK, wins: oldWins, panels: oldPanels }, { chatWindows: oldWins, chatPanels: oldPanels })).toEqual({ wins: oldWins, panels: oldPanels, moved: false });
  expect(sceneOf({ ...EMPTY_WORK, wins: newer }, { chatWindows: oldWins, chatPanels: oldPanels })).toEqual({ wins: newer, panels: oldPanels, moved: true });
});
