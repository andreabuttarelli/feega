import { describe, expect, it } from 'vitest';
import { buildNameOf } from './build-name.js';

describe('the name of a build', () => {
  it('uses the commit of GitHub when Vercel leaves its own empty, so every deploy has a new name', () => {
    expect(buildNameOf('0.3.0', { VERCEL_GIT_COMMIT_SHA: '', GITHUB_SHA: '5ab1ca4818aaaabbbb' })).toBe('0.3.0+5ab1ca4818aa');
  });

  it('prefers the commit Vercel gives', () => {
    expect(buildNameOf('0.3.0', { VERCEL_GIT_COMMIT_SHA: 'abcdefabcdefabcdef', GITHUB_SHA: '5ab1ca4818' })).toBe('0.3.0+abcdefabcdef');
  });

  it('is dev on a computer', () => {
    expect(buildNameOf('0.3.0', {})).toBe('0.3.0+dev');
  });
});
