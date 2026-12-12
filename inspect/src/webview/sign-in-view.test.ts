import { describe, expect, it } from 'vitest';
import { Browser, Problem, type SignInView } from '../messages';
import { dialogKind, DialogKind, headingOf, inlineOf, moreOf, needsAccess, problemText, reloadWanted, syncLabel } from './sign-in-view';

const view = (over: Partial<SignInView> = {}): SignInView => ({ installed: [Browser.Chrome, Browser.Safari], synced: null, chosen: null, asked: false, problem: null, tried: null, login: false, revision: 0, busy: null, defaultBrowser: null, icons: {}, ...over });

const MANY = [Browser.Chrome, Browser.Safari, Browser.Firefox, Browser.Brave, Browser.Arc];

describe('sign-in view', () => {
  it('shows at most three browsers inline and puts the rest under more', () => {
    expect(inlineOf(view({ installed: MANY }))).toEqual([Browser.Chrome, Browser.Safari, Browser.Firefox]);
    expect(moreOf(view({ installed: MANY }))).toEqual([Browser.Brave, Browser.Arc]);
    expect(moreOf(view())).toEqual([]);
  });

  it('asks on first open when no choice was made and a browser is detected', () => {
    expect(dialogKind(view())).toBe(DialogKind.First);
    expect(dialogKind(view({ asked: true }))).toBeNull();
    expect(dialogKind(view({ installed: [] }))).toBeNull();
    expect(dialogKind(null)).toBeNull();
  });

  it('never asks while a browser is synced', () => {
    expect(dialogKind(view({ synced: Browser.Chrome, chosen: Browser.Chrome, asked: true }))).toBeNull();
  });

  it('asks again only when the chosen browser has a problem', () => {
    expect(dialogKind(view({ chosen: Browser.Chrome, asked: true, problem: Problem.NoneForApp }))).toBe(DialogKind.Problem);
    expect(dialogKind(view({ chosen: Browser.Chrome, asked: true }))).toBeNull();
  });

  it('words the heading for a login page, for the first open and for a browser with no session', () => {
    expect(headingOf(view({ login: true }), DialogKind.First)).toBe('This page asks you to sign in');
    expect(headingOf(view(), DialogKind.First)).toBe('Use your browser sign-in?');
    expect(headingOf(view({ chosen: Browser.Firefox, problem: Problem.NoneForApp, tried: { browser: Browser.Firefox, origin: 'http://localhost:3000' } }), DialogKind.Problem)).toBe('Sign in to http://localhost:3000 in Firefox first');
  });

  it('names the browser to sync from', () => {
    expect(syncLabel(Browser.Chrome)).toBe('Sync sign-in from Chrome');
    expect(syncLabel(Browser.Firefox)).toBe('Sync sign-in from Firefox');
  });

  it('explains Full Disk Access and offers the System Settings button only for it', () => {
    expect(problemText(Problem.FullDiskAccess)).toContain('Full Disk Access');
    expect(needsAccess(view({ problem: Problem.FullDiskAccess }))).toBe(true);
    expect(needsAccess(view({ problem: Problem.NoneForApp }))).toBe(false);
  });

  it('tells to choose Always Allow when the Keychain was refused', () => {
    expect(problemText(Problem.KeychainRefused)).toContain('Always Allow');
  });

  it('reloads on a new revision, or on a first view that is already synced', () => {
    expect(reloadWanted(view(), view({ revision: 1, synced: Browser.Chrome }))).toBe(true);
    expect(reloadWanted(view({ revision: 1 }), view({ revision: 1, problem: Problem.NoneForApp }))).toBe(false);
    expect(reloadWanted(null, view({ synced: Browser.Chrome }))).toBe(true);
    expect(reloadWanted(null, view())).toBe(false);
  });
});
