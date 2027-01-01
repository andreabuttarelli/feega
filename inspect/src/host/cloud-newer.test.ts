import { describe, expect, it, vi } from 'vitest';
import { cloudNewerHost, HostKind, type CloudNewerResult, type CloudNewerView } from './cloud-newer';

const PROJECT = '11111111-1111-4111-8111-111111111111';
const REV_1 = 'bbbb2222bbbb2222';
const REV_2 = 'cccc3333cccc3333';

function setup(options: { host?: HostKind; replies?: CloudNewerResult[]; projectId?: string | null; kept?: Record<string, string> } = {}) {
  let kept = options.kept ?? {};
  const { host = HostKind.Local, replies = [], projectId = PROJECT } = options;
  const views: (CloudNewerView | null)[] = [];
  let index = 0;
  const cloudNewer = vi.fn(async () => replies[Math.min(index++, replies.length - 1)] ?? { newer: false, rev: null });
  const checker = cloudNewerHost({
    api: { cloudNewer, sandboxUrl: (id) => `https://oh.feega.app/app/sandbox/${id}` },
    projectId: () => projectId,
    host,
    dismissed: { read: () => kept, keep: (all) => (kept = all) },
    post: (view) => views.push(view)
  });

  return { checker, views, cloudNewer };
}

describe('cloud newer notice in the host', () => {
  it('shows the notice once for the same state of work', async () => {
    const { checker, views } = setup({
      replies: [
        { newer: true, rev: REV_1 },
        { newer: true, rev: REV_1 }
      ]
    });

    await checker.check();
    await checker.check();

    expect(views).toEqual([{ project: PROJECT, url: `https://oh.feega.app/app/sandbox/${PROJECT}`, rev: REV_1 }]);
  });

  it('stays dismissed until Cloud holds something newer', async () => {
    const { checker, views } = setup({
      replies: [
        { newer: true, rev: REV_1 },
        { newer: true, rev: REV_1 },
        { newer: true, rev: REV_2 }
      ]
    });

    await checker.check();
    checker.dismiss();
    await checker.check();
    await checker.check();

    expect(views).toEqual([
      { project: PROJECT, url: `https://oh.feega.app/app/sandbox/${PROJECT}`, rev: REV_1 },
      null,
      { project: PROJECT, url: `https://oh.feega.app/app/sandbox/${PROJECT}`, rev: REV_2 }
    ]);
  });

  it('stays quiet when offline or when the check fails', async () => {
    const views: (CloudNewerView | null)[] = [];
    const checker = cloudNewerHost({
      api: {
        cloudNewer: async () => {
          throw new Error('offline');
        }
      },
      projectId: () => PROJECT,
      host: HostKind.Local,
      dismissed: { read: () => ({}), keep: () => undefined },
      post: (view) => views.push(view)
    });

    await checker.check();

    expect(views).toEqual([]);
  });

  it('stays quiet inside Cloud itself', async () => {
    const { checker, views, cloudNewer } = setup({
      host: HostKind.Cloud,
      replies: [{ newer: true, rev: REV_1 }]
    });

    await checker.check();

    expect(cloudNewer).not.toHaveBeenCalled();
    expect(views).toEqual([]);
  });

  it('stays dismissed after a restart', async () => {
    const { checker, views } = setup({ kept: { [PROJECT]: REV_1 }, replies: [{ newer: true, rev: REV_1 }] });

    await checker.check();

    expect(views).toEqual([]);
  });
});
