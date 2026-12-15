import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DeployTarget, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { saveDeploy } from './deploy/deploy-script';
import { memoryAccountStore } from './account';
import type { Platform } from './platform';
import { inspectSession } from './session';

type Published = Extract<ViewMessage, { kind: ToView.Publish }>;

async function opened(script: string | null) {
  const dir = mkdtempSync(join(tmpdir(), 'feega-publish-'));
  writeFileSync(join(dir, 'package.json'), '{}');
  if (script !== null) {
    saveDeploy(dir, DeployTarget.Production, script);
  }
  const sent: ViewMessage[] = [];
  let hear: (message: HostMessage) => void = () => undefined;
  const platform = { account: memoryAccountStore(), version: '1', launcher: '', send: (message: ViewMessage) => void sent.push(message), receive: (handler: (message: HostMessage) => void) => void (hear = handler), settings: () => ({}), stored: () => undefined, store: async () => undefined, log: () => undefined } as unknown as Platform;
  const session = inspectSession(platform, dir);
  await new Promise((resolve) => setTimeout(resolve, 50));
  const published = () => sent.filter((m): m is Published => m.kind === ToView.Publish);

  return { published, hear: (message: HostMessage) => hear(message), session };
}

const until = async (check: () => boolean) => {
  while (!check()) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

describe('the Publish panel', () => {
  it('lists staging and production, neither ready, when the project has no deploy scripts', async () => {
    const { published, hear, session } = await opened(null);

    hear({ kind: ToHost.PublishInfo });
    await until(() => published().length > 0);

    expect(published()[0].targets.map((t) => [t.target, t.ready])).toEqual([[DeployTarget.Staging, false], [DeployTarget.Production, false]]);
    await session.stop();
  });

  it('deploys production, then shows its live address', async () => {
    const { published, hear, session } = await opened('echo "Live at https://shop.example.com"\n');

    hear({ kind: ToHost.Publish, target: DeployTarget.Production });
    await until(() => published().some((m) => m.running === null));

    expect(published()[0].running).toBe(DeployTarget.Production);
    expect(published().at(-1)!.targets.find((t) => t.target === DeployTarget.Production)!.url).toBe('https://shop.example.com');
    await session.stop();
  });

  it('says the deploy failed, with its last lines', async () => {
    const { published, hear, session } = await opened('echo "Error: not logged in to vercel"\nexit 1\n');

    hear({ kind: ToHost.Publish, target: DeployTarget.Production });
    await until(() => published().some((m) => m.failed !== null));

    expect(published().at(-1)!.failed).toEqual({ target: DeployTarget.Production, log: ['Error: not logged in to vercel'] });
    await session.stop();
  });
});
