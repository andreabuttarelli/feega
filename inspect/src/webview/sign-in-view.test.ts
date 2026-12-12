import { describe, expect, it } from 'vitest';
import { Browser, Problem, type SignInView } from '../messages';
import { syncChanged, asksFirst, choicesOf, othersOf, syncLabel, problemText, needsAccess } from './sign-in-view';

const view = (over: Partial<SignInView> = {}): SignInView => ({ installed: [Browser.Chrome, Browser.Safari], synced: null, asked: false, problem: null, ...over });

describe('sign-in view', () => {
  it('offers only Chrome and Safari in the dialog, and only the installed ones', () => {
    expect(choicesOf(view())).toEqual([Browser.Chrome, Browser.Safari]);
    expect(choicesOf(view({ installed: [Browser.Safari, Browser.Brave] }))).toEqual([Browser.Safari]);
  });

  it('puts the other browsers in the popover', () => {
    expect(othersOf(view({ installed: [Browser.Chrome, Browser.Brave, Browser.Arc] }))).toEqual([Browser.Brave, Browser.Arc]);
  });

  it('asks on first open, never again once answered, and not without a browser to offer', () => {
    expect(asksFirst(view())).toBe(true);
    expect(asksFirst(view({ asked: true }))).toBe(false);
    expect(asksFirst(view({ installed: [Browser.Brave] }))).toBe(false);
    expect(asksFirst(null)).toBe(false);
  });

  it('names the browser to sync from', () => {
    expect(syncLabel(Browser.Chrome)).toBe('Sync sign-in from Chrome');
    expect(syncLabel(Browser.Safari)).toBe('Sync sign-in from Safari');
  });

  it('explains Full Disk Access and offers the System Settings button only for it', () => {
    expect(problemText(Problem.FullDiskAccess)).toContain('Full Disk Access');
    expect(needsAccess(view({ problem: Problem.FullDiskAccess }))).toBe(true);
    expect(needsAccess(view({ problem: Problem.NoneForApp }))).toBe(false);
  });

  it('reloads the app only when the synced browser changes', () => {
    expect(syncChanged(view(), view({ synced: Browser.Chrome }))).toBe(true);
    expect(syncChanged(view({ synced: Browser.Chrome }), view())).toBe(true);
    expect(syncChanged(view(), view({ problem: Problem.NoneForApp }))).toBe(false);
    expect(syncChanged(null, view())).toBe(false);
  });
});
