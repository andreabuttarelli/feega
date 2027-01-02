import { describe, expect, it } from 'vitest';
import { Back, backTarget, parentOf } from './parent';

describe('parentOf', () => {
  it.each([
    ['/', null],
    ['/inbox', '/'],
    ['/inbox/p1', '/inbox'],
    ['/swipes', '/'],
    ['/projects', '/'],
    ['/apps', '/'],
    ['/login', '/'],
    ['/email', '/login'],
    ['/onboarding', null],
    ['/settings', '/'],
    ['/thread/abc', '/'],
    ['/thread/new', '/'],
    ['/run/7', '/'],
    ['/page', '/'],
    ['/paywall', '/settings'],
    ['/delete-account', '/settings']
  ])('%s goes to %s', (path, parent) => {
    expect(parentOf(path, { inApp: true, signedIn: true })).toBe(parent);
  });

  it('the start goes back to settings in the app, to the login for a guest, nowhere right after signing in', () => {
    expect(parentOf('/connect', { inApp: true, signedIn: true })).toBe('/settings');
    expect(parentOf('/connect', { inApp: false, signedIn: false })).toBe('/login');
    expect(parentOf('/connect', { inApp: false, signedIn: true })).toBeNull();
  });

  it('before the app is open, the login is a root and the checkout goes back to the start', () => {
    expect(parentOf('/login', { inApp: false, signedIn: false })).toBeNull();
    expect(parentOf('/paywall', { inApp: false, signedIn: true })).toBe('/connect');
  });
});

describe('backTarget', () => {
  it('pops the stack when there is history', () => {
    expect(backTarget('/paywall', { inApp: true, signedIn: true, canGoBack: true })).toEqual({ kind: Back.Pop });
  });

  it('replaces with the parent when the stack is empty', () => {
    expect(backTarget('/paywall', { inApp: true, signedIn: true, canGoBack: false })).toEqual({ kind: Back.Replace, to: '/settings' });
  });

  it('does nothing on a root screen instead of leaving the app', () => {
    expect(backTarget('/', { inApp: true, signedIn: true, canGoBack: false })).toEqual({ kind: Back.Stay });
  });

  it('a deep-linked thread goes to the chat list', () => {
    expect(backTarget('/thread/abc', { inApp: true, signedIn: true, canGoBack: false })).toEqual({ kind: Back.Replace, to: '/' });
  });

  it('a deep-linked inbox message goes back to the inbox list', () => {
    expect(backTarget('/inbox/prop-9', { inApp: true, signedIn: true, canGoBack: false })).toEqual({ kind: Back.Replace, to: '/inbox' });
  });
});
