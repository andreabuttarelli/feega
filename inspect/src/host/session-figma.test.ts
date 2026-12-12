import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Kind } from '@feega/live-edit/import-kinds';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import { FigmaStep, type FigmaApi, type FigmaView } from './figma-import';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const CSS = '@theme {\n  --color-primary-500: #3b82f6;\n}\n';

const api: FigmaApi = {
  status: async () => ({ team: 'Acme', connected: true, connectedBy: 'Ada', canManage: true }),
  connect: async () => ({ redirectUrl: 'https://connect.test/x' }),
  tokens: async () => ({
    tokens: [
      { name: '--color-primary-500', kind: Kind.Color, value: '#ff0000' },
      { name: '--radius-md', kind: Kind.Radius, value: '8px' }
    ],
    outcome: 'styles'
  })
};

async function setup() {
  const root = mkdtempSync(join(tmpdir(), 'feega-figma-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/app.css'), CSS);
  const sent: ViewMessage[] = [];
  let deliver: (m: HostMessage) => unknown = () => undefined;
  const account = memoryAccountStore();
  await account.write({ access_token: 't', refresh_token: 'r', expires_at: 9999999999, user: { id: 'u', email: 'a@x.test' } });
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({ [SettingKey.PreviewUnknown]: false }),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account,
    onboarding: memoryOnboardingStore(),
    teams: { teamUrl: 'x', teams: async () => [], chooseTeam: async () => undefined, figma: api },
    openExternal: () => undefined,
    watchFiles: () => ({ dispose: () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);

  return { root, sent, send: (m: HostMessage) => deliver(m) };
}

const views = (sent: ViewMessage[]) => sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Figma }> => m.kind === ToView.Figma).map((m) => m.view);
const last = (sent: ViewMessage[]): FigmaView => views(sent).at(-1)!;

describe('Figma import through the session', () => {
  it('goes from the status to the diff to the written tokens as one undoable change', async () => {
    const { root, sent, send } = await setup();

    await send({ kind: ToHost.FigmaStatus });
    expect(last(sent).step).toBe(FigmaStep.Connected);

    await send({ kind: ToHost.FigmaDiff, file: 'https://www.figma.com/design/AbC123xyz/x' });
    expect(last(sent).rows?.map((r) => r.action)).toEqual(['update', 'add']);

    await send({ kind: ToHost.FigmaApply, keys: ['--color-primary-500|', '--radius-md|'] });

    expect(readFileSync(join(root, 'src/app.css'), 'utf8')).toBe('@theme {\n  --color-primary-500: #ff0000;\n  --radius-md: 8px;\n}\n');
    expect(last(sent)).toMatchObject({ step: FigmaStep.Applied, applied: { count: 2 } });

    await send({ kind: ToHost.Undo });

    expect(readFileSync(join(root, 'src/app.css'), 'utf8')).toBe(CSS);
  });
});
