import { describe, expect, it, vi } from 'vitest';
import { AccessError, GitHubStatus } from '$lib/server/cloud-vm/github';
import { openPullFor, type PullHub } from './open-pull';

const INPUT = { repo: 'acme/shop', head: 'feat/hero', base: 'main', title: 'Add hero', body: '- Add hero', draft: 'no' };

const hubOf = (open: PullHub['openPull']): PullHub => ({ openPull: open });

describe('opening a pull request through the team GitHub', () => {
  it('opens it and answers the link and number', async () => {
    const open = vi.fn(async () => ({ url: 'https://github.com/acme/shop/pull/4', number: 4 }));

    expect(await openPullFor(hubOf(open), { ...INPUT, draft: 'yes' })).toEqual({ status: 200, body: { url: 'https://github.com/acme/shop/pull/4', number: 4 } });
    expect(open).toHaveBeenCalledWith({ repo: 'acme/shop', head: 'feat/hero', base: 'main', title: 'Add hero', body: '- Add hero', draft: true });
  });

  it('asks the team to connect GitHub when it has not', async () => {
    expect(await openPullFor(null, INPUT)).toEqual({ status: 409, body: { error: 'github_not_connected', message: 'Connect GitHub for your team in the Feega settings first.' } });
  });

  it.each([
    ['a repo that is not owner/name', { ...INPUT, repo: 'acme' }],
    ['a repo with a path in it', { ...INPUT, repo: 'acme/shop/../x' }],
    ['no head', { ...INPUT, head: '' }],
    ['no base', { ...INPUT, base: ' ' }],
    ['no title', { ...INPUT, title: '' }],
    ['no body field', { ...INPUT, body: undefined }],
    ['nothing', null]
  ])('refuses %s without calling GitHub', async (_name, input) => {
    const open = vi.fn();

    expect((await openPullFor(hubOf(open), input)).status).toBe(400);
    expect(open).not.toHaveBeenCalled();
  });

  it('explains a refusal of GitHub for a branch that is not pushed or already has a pull request', async () => {
    const out = await openPullFor(hubOf(async () => Promise.reject(new GitHubStatus(422, 'POST /repos/acme/shop/pulls: 422'))), INPUT);

    expect(out).toEqual({ status: 422, body: { error: 'github_refused', message: 'GitHub refused it: the branch is not on GitHub, or a pull request is already open for it.' } });
  });

  it('points to the install page when Feega cannot reach the repo', async () => {
    const out = await openPullFor(hubOf(async () => Promise.reject(new AccessError('https://github.com/apps/feega/installations/new'))), INPUT);

    expect(out.status).toBe(403);
    expect(out.body).toMatchObject({ error: 'no_access' });
  });

  it('answers 502 to any other GitHub failure', async () => {
    expect((await openPullFor(hubOf(async () => Promise.reject(new GitHubStatus(500, 'boom'))), INPUT)).status).toBe(502);
  });
});
