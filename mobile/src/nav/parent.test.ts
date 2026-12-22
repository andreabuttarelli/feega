import { describe, expect, it } from 'vitest';
import { Back, backTarget, parentOf } from './parent';

describe('parentOf', () => {
  it.each([
    ['/', null],
    ['/swipes', null],
    ['/projects', null],
    ['/login', null],
    ['/onboarding', null],
    ['/settings', '/'],
    ['/thread/abc', '/'],
    ['/thread/new', '/'],
    ['/run/7', '/'],
    ['/page', '/'],
    ['/paywall', '/settings'],
    ['/delete-account', '/settings']
  ])('%s goes to %s', (path, parent) => {
    expect(parentOf(path, { inApp: true })).toBe(parent);
  });

  it('connect has a parent only inside the app', () => {
    expect(parentOf('/connect', { inApp: true })).toBe('/settings');
    expect(parentOf('/connect', { inApp: false })).toBeNull();
  });
});

describe('backTarget', () => {
  it('pops the stack when there is history', () => {
    expect(backTarget('/paywall', { inApp: true, canGoBack: true })).toEqual({ kind: Back.Pop });
  });

  it('replaces with the parent when the stack is empty', () => {
    expect(backTarget('/paywall', { inApp: true, canGoBack: false })).toEqual({ kind: Back.Replace, to: '/settings' });
  });

  it('does nothing on a root screen instead of leaving the app', () => {
    expect(backTarget('/', { inApp: true, canGoBack: false })).toEqual({ kind: Back.Stay });
  });

  it('a deep-linked thread goes to the chat list', () => {
    expect(backTarget('/thread/abc', { inApp: true, canGoBack: false })).toEqual({ kind: Back.Replace, to: '/' });
  });
});
