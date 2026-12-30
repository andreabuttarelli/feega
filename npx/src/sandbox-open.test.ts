import { describe, expect, it } from 'vitest';
import { EDITOR_FIRST, OPENS_EARLY, SHARE_LIVE, SITE_SETTLED } from '../../packages/share-protocol/src/live';
import { sandboxOpen } from './sandbox-open';

function later<T>() {
  let settle: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => (settle = resolve));

  return { promise, settle };
}

describe('opening a project on a Cloud machine', () => {
  it('says the share is live as soon as it is, without waiting for the site', async () => {
    const lines: string[] = [];
    const share = later<{ live: true }>();
    const site = later<string>();

    const opening = sandboxOpen({ say: (line) => lines.push(line), share: () => share.promise, site: () => site.promise });
    share.settle({ live: true });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(lines).toEqual([EDITOR_FIRST, OPENS_EARLY, SHARE_LIVE]);

    site.settle('app');
    await opening.site;
    expect(lines).toEqual([EDITOR_FIRST, OPENS_EARLY, SHARE_LIVE, SITE_SETTLED]);
  });

  it('says the site settled, then that the share failed, when the share is the slow one', async () => {
    const lines: string[] = [];
    const share = later<{ live: false; reason: string }>();

    const opening = sandboxOpen({ say: (line) => lines.push(line), share: () => share.promise, site: async () => 'app' });
    await opening.site;
    share.settle({ live: false, reason: 'the relay refused the connection (401)' });
    await opening.shared;

    expect(lines).toEqual([EDITOR_FIRST, OPENS_EARLY, SITE_SETTLED, 'feega: share failed: the relay refused the connection (401)']);
  });

  it('settles the site even when it is refused', async () => {
    const lines: string[] = [];

    const opening = sandboxOpen({ say: (line) => lines.push(line), share: async () => ({ live: true as const }), site: async () => 'refused' });
    await opening.site;
    await opening.shared;

    expect(lines).toContain(SITE_SETTLED);
    expect(lines).toContain(SHARE_LIVE);
  });
});
