import { describe, expect, it } from 'vitest';
import { attachedShareApi, shareApiOf } from './sandbox-share';

const share = { sid: 'abc123', hostToken: 'tok', url: 'https://oh.feega.app/s/abc123', expiresAt: '2026-12-05T10:00:00Z' };

describe('which share api a host uses', () => {
  const real = { marker: 'real' } as never;

  it('is the account api when nothing is attached', () => {
    expect(shareApiOf(null, real)).toBe(real);
  });

  it('is the attached one in a sandbox, where there is no account', async () => {
    const api = shareApiOf(share, real);

    expect(await api.startSession('x', 'editor' as never, 'org')).toMatchObject({ id: 'abc123', hostToken: 'tok' });
  });
});

describe('the share api of a sandbox', () => {
  const api = attachedShareApi(share);

  it('hands back the session the server already made, with its host token, instead of starting one', async () => {
    expect(await api.startSession('shop', 'editor' as never, 'org')).toEqual({ id: 'abc123', url: share.url, hostToken: 'tok', expiresAt: share.expiresAt });
  });

  it('leaves the heartbeat to the server, which has no account in the sandbox to send one', async () => {
    await expect(api.heartbeat('abc123')).resolves.toEqual({ ok: true });
  });

  it('closes without a snapshot upload, since the server parks the session', async () => {
    expect(await api.closeSession('abc123')).toEqual({ snapshotUploadUrl: '' });
  });

  it('lets members in and out of the session through the relay, never through an account call', async () => {
    await expect(api.setMember('abc123', 'u1', 'editor' as never)).resolves.toBeUndefined();
    expect(await api.cloudPlan()).toMatchObject({ shareLink: true, shareOrg: true });
    expect(await api.profileName()).toBe('Feega Cloud');
  });
});
