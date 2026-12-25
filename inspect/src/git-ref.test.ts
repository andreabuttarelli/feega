import { describe, expect, it } from 'vitest';
import { RefKind, codeToken, proseTokens, safeToken } from './git-ref';

const tokens = (text: string): string[] => proseTokens(text).map((found) => found.token);

describe('references found in prose', () => {
  it('finds issue and pull request numbers', () => {
    expect(tokens('fixed in #123 and (#45).')).toEqual(['#123', '#45']);
  });

  it('leaves colours, long numbers and glued words alone', () => {
    expect(tokens('color: #333333; and #123abc and a#12 and x&#12')).toEqual([]);
  });

  it('finds a commit hash that has a digit', () => {
    expect(tokens('see 9d68d06201 for it')).toEqual(['9d68d06201']);
    expect(tokens('see 9d68d0 for it')).toEqual([]);
    expect(tokens('an effaced word')).toEqual([]);
  });

  it('finds a branch name that has a slash', () => {
    expect(tokens('on feat/chat-refs now')).toEqual(['feat/chat-refs']);
  });

  it('does not take file paths or links for branches', () => {
    expect(tokens('edit src/webview/App.svelte and https://github.com/a/b/pull/12 here')).toEqual([]);
    expect(tokens('the src/webview folder')).toEqual(['src/webview']);
  });

  it('keeps the position of each one', () => {
    const [found] = proseTokens('go #7 now');

    expect(found).toEqual({ token: '#7', start: 3, end: 5 });
  });
});

describe('references in inline code', () => {
  it('takes a whole code span that is a name, a number or a hash', () => {
    expect(codeToken('main')).toBe('main');
    expect(codeToken('feat/x-1')).toBe('feat/x-1');
    expect(codeToken('#12')).toBe('#12');
    expect(codeToken('abcdef1')).toBe('abcdef1');
  });

  it('refuses anything else', () => {
    expect(codeToken('npm run build')).toBeNull();
    expect(codeToken('--force')).toBeNull();
    expect(codeToken('a;b')).toBeNull();
    expect(codeToken('&lt;x&gt;')).toBeNull();
  });
});

describe('what may reach git and gh', () => {
  it('tells the kind of shape a token has', () => {
    expect(safeToken('#12')).toBe(RefKind.Number);
    expect(safeToken('deadbee')).toBe(RefKind.Commit);
    expect(safeToken('feat/chat-refs')).toBe(RefKind.Name);
  });

  it('never lets a name that starts with a dash through', () => {
    expect(safeToken('-rf')).toBeNull();
    expect(safeToken('--upload-pack=x')).toBeNull();
    expect(safeToken('-1')).toBeNull();
  });

  it('refuses shell and git syntax', () => {
    for (const bad of ['a b', 'a;b', 'a$(x)', 'a`x`', 'a|b', 'a..b', 'a//b', 'a@{1}', 'a^', 'a~1', 'a:b', 'a\nb', '', '#', '#x', '#123456', '/abs', 'a/', 'a.lock']) {
      expect(safeToken(bad), bad).toBeNull();
    }
  });
});
