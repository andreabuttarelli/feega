import { describe, expect, it } from 'vitest';
import { backDriven, driveScript } from './drive';

describe('the debug drive of the editor tabs', () => {
  it('clicks the tab named in the link in a development bundle', () => {
    expect(driveScript('boards', true)).toContain('phone-tab-boards');
  });

  it('does nothing in a release bundle', () => {
    expect(driveScript('boards', false)).toBeUndefined();
  });

  it('does nothing for a name that is not a tab', () => {
    expect(driveScript('x"); alert(1); ("', true)).toBeUndefined();
    expect(driveScript(undefined, true)).toBeUndefined();
  });

  it('goes back by link only in a development bundle', () => {
    expect(backDriven('back', true)).toBe(true);
    expect(backDriven('back', false)).toBe(false);
    expect(backDriven('boards', true)).toBe(false);
  });
});
