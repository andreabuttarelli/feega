import { describe, expect, it } from 'vitest';
import { compareUrl, githubRemoteOf } from './github-remote';

describe('the GitHub remote of origin', () => {
  it.each([
    'git@github.com:acme/shop.git',
    'git@github.com:acme/shop',
    'ssh://git@github.com/acme/shop.git',
    'ssh://git@github.com:22/acme/shop.git',
    'https://github.com/acme/shop.git',
    'https://github.com/acme/shop',
    'https://github.com/acme/shop/',
    'https://x-access-token:abc@github.com/acme/shop.git',
    'git://github.com/acme/shop.git'
  ])('reads owner and repo from %s', (url) => {
    expect(githubRemoteOf(url)).toEqual({ owner: 'acme', repo: 'shop' });
  });

  it('keeps dots and dashes in names', () => {
    expect(githubRemoteOf('git@github.com:acme-co/site.v2.git')).toEqual({ owner: 'acme-co', repo: 'site.v2' });
  });

  it.each(['git@gitlab.com:acme/shop.git', 'https://bitbucket.org/acme/shop.git', 'https://github.com.evil.example/acme/shop', '/srv/git/shop.git', ''])('does not claim %s', (url) => {
    expect(githubRemoteOf(url)).toBeNull();
  });
});

describe('the compare URL', () => {
  it('opens the compare page with the form expanded', () => {
    expect(compareUrl({ owner: 'acme', repo: 'shop' }, 'main', 'feat/hero')).toBe('https://github.com/acme/shop/compare/main...feat/hero?expand=1');
  });

  it('encodes characters that would break the path', () => {
    expect(compareUrl({ owner: 'acme', repo: 'shop' }, 'main', 'fix/a b#1')).toBe('https://github.com/acme/shop/compare/main...fix/a%20b%231?expand=1');
  });
});
