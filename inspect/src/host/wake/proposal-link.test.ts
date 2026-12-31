import { describe, expect, it } from 'vitest';
import { knownProposal, proposalLink, proposalTargetOf } from './proposal-link';

describe('a proposal link', () => {
  it('round-trips a local folder', () => {
    expect(proposalTargetOf(proposalLink('/Users/a/shop', 'p-1'))).toEqual({ dir: '/Users/a/shop', id: 'p-1' });
  });

  it.each(['\\\\host\\share', '//host/share', '\\\\?\\UNC\\host\\share', '/\\host\\share', '\\/host/share'])('refuses the network folder %s', (dir) => {
    expect(proposalTargetOf(proposalLink(dir, 'p-1'))).toBeNull();
  });

  it('reaches only a folder already opened in Feega', () => {
    const target = { dir: '/Users/a/shop', id: 'p-1' };

    expect(knownProposal(target, ['/Users/a/shop'])).toBe('/Users/a/shop');
    expect(knownProposal(target, ['/Users/a/blog'])).toBeNull();
    expect(knownProposal({ ...target, dir: '/Users/a/shop/../evil' }, ['/Users/a/shop'])).toBeNull();
  });
});
