import { describe, expect, it } from 'vitest';
import { DeskAct } from '../../../inspect/src/webview/project-menu';
import { stateChanged, stateText, tabRequests, viewsChanged } from './desk-tabs';

describe('tab requests', () => {
  it('holds a tab action until the page asks for it', () => {
    const queue = tabRequests();
    const ask = queue.ask('tab-2', DeskAct.ShowTab, 'about');

    expect(ask).toBeNull();
    expect(queue.take('tab-2')).toEqual([{ act: DeskAct.ShowTab, tab: 'about' }]);
    expect(queue.ask('tab-2', DeskAct.CloseTab, 'home')).toEqual({ act: DeskAct.CloseTab, tab: 'home' });
  });

  it('forgets pending actions when a project closes', () => {
    const queue = tabRequests();
    queue.ask('tab-2', DeskAct.CloseTab, 'home');
    queue.forget('tab-2');

    expect(queue.take('tab-2')).toEqual([]);
  });

  it('holds a project menu opening until the page asks for it', () => {
    const queue = tabRequests();

    expect(queue.ask('tab-2', DeskAct.ProjectMenu, '')).toBeNull();
    expect(queue.take('tab-2')).toEqual([{ act: DeskAct.ProjectMenu, tab: '' }]);
  });
});

describe('no change, no push', () => {
  it('treats the same state as unchanged and any change as changed', () => {
    const state = { tabs: [{ id: 'home', title: 'Home', closable: true }], active: 'home', branch: 'main' };

    expect(stateChanged(stateText(state), state)).toBe(false);
    expect(stateChanged(stateText(state), { ...state, active: 'about' })).toBe(true);
  });

  it('treats the same tabs, active tab and branch as unchanged', () => {
    const views = { tabs: [{ id: 'home', title: 'Home', closable: true }], active: 'home', branch: 'main' };

    expect(viewsChanged(views, { tabs: [...views.tabs], active: 'home', branch: 'main' })).toBe(false);
    expect(viewsChanged(views, { ...views, tabs: [...views.tabs, { id: 'about', title: 'About', closable: true }] })).toBe(true);
  });
});
