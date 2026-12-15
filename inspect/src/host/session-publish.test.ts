import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PublishState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { saveDeploy } from './deploy/deploy-script';
import { DEPLOY_PROMPT } from './deploy/deploy-prompt';
import type { Platform } from './platform';
import { inspectSession } from './session';

async function opened(script: string | null) {
  const dir = mkdtempSync(join(tmpdir(), 'feega-publish-'));
  writeFileSync(join(dir, 'package.json'), '{}');
  if (script !== null) {
    saveDeploy(dir, script);
  }
  const sent: ViewMessage[] = [];
  let hear: (message: HostMessage) => void = () => undefined;
  const platform = { version: '1', launcher: '', send: (message: ViewMessage) => void sent.push(message), receive: (handler: (message: HostMessage) => void) => void (hear = handler), settings: () => ({}), stored: () => undefined, store: async () => undefined, log: () => undefined } as unknown as Platform;
  const session = inspectSession(platform, dir);
  await new Promise((resolve) => setTimeout(resolve, 50));

  return { sent, hear: (message: HostMessage) => hear(message), session };
}

const settled = (sent: ViewMessage[]) => new Promise<void>((resolve) => {
  const check = () => (sent.some((m) => m.kind === ToView.Publish && (m.state === PublishState.Done || m.state === PublishState.Failed)) ? resolve() : setTimeout(check, 20));
  check();
});

describe('the Publish button', () => {
  it('asks for a deploy setup, with the prompt for an agent, when the project has no deploy script', async () => {
    const { sent, hear, session } = await opened(null);

    hear({ kind: ToHost.Publish });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(sent).toContainEqual({ kind: ToView.Publish, state: PublishState.NeedsSetup, prompt: DEPLOY_PROMPT });
    await session.stop();
  });

  it('runs the deploy script and shows the live address', async () => {
    const { sent, hear, session } = await opened('echo "Live at https://shop.example.com"\n');

    hear({ kind: ToHost.Publish });
    await settled(sent);

    expect(sent).toContainEqual({ kind: ToView.Publish, state: PublishState.Running, prompt: DEPLOY_PROMPT });
    expect(sent).toContainEqual({ kind: ToView.Publish, state: PublishState.Done, prompt: DEPLOY_PROMPT, url: 'https://shop.example.com' });
    await session.stop();
  });

  it('says the deploy failed, with its last lines', async () => {
    const { sent, hear, session } = await opened('echo "Error: not logged in to vercel"\nexit 1\n');

    hear({ kind: ToHost.Publish });
    await settled(sent);

    expect(sent).toContainEqual({ kind: ToView.Publish, state: PublishState.Failed, prompt: DEPLOY_PROMPT, log: ['Error: not logged in to vercel'] });
    await session.stop();
  });
});
