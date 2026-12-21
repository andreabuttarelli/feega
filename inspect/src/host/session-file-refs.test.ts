import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type Source, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

function setup() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'feega-file-refs-')));
  const root = join(base, 'app');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'a.ts'), '');
  writeFileSync(join(base, 'secret.ts'), '');
  symlinkSync(join(base, 'secret.ts'), join(root, 'src', 'leak.ts'));
  const sent: ViewMessage[] = [];
  const opened: Source[] = [];
  let deliver: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({ [SettingKey.PreviewUnknown]: false }),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    openSource: async (_root: string, at: Source) => void opened.push(at),
    watchFiles: () => ({ dispose: () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);

  return { sent, opened, send: (m: HostMessage) => deliver(m) };
}

describe('file chips through the session', () => {
  it('answers which referenced paths are project files', async () => {
    const { sent, send } = setup();

    await send({ kind: ToHost.FileRefs, paths: ['src/a.ts', 'src/none.ts', 'src/leak.ts'] });

    expect(sent.find((m) => m.kind === ToView.FileRefs)).toEqual({ kind: ToView.FileRefs, resolved: { 'src/a.ts': 'src/a.ts', 'src/none.ts': null, 'src/leak.ts': null } });
  });

  it('opens a clicked chip in the editor at its line range', async () => {
    const { opened, send } = setup();

    await send({ kind: ToHost.OpenFile, file: 'src/a.ts', line: 155, endLine: 178 });

    expect(opened).toEqual([{ file: 'src/a.ts', line: 155, col: 1, endLine: 178 }]);
  });

  it('refuses to open a file outside the project, a parent path or a symlink out', async () => {
    const { opened, send } = setup();

    await send({ kind: ToHost.OpenFile, file: '/etc/hosts' });
    await send({ kind: ToHost.OpenFile, file: '../secret.ts' });
    await send({ kind: ToHost.OpenFile, file: 'src/leak.ts' });

    expect(opened).toEqual([]);
  });
});
