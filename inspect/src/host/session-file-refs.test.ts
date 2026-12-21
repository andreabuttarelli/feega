import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FileShow, ToHost, ToView, type HostMessage, type Source, type ViewMessage } from '../messages';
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
  mkdirSync(join(base, 'out'));
  writeFileSync(join(base, 'out', 'shot.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]));
  writeFileSync(join(base, 'out', 'run.log'), 'ok');
  symlinkSync(join(base, 'secret.ts'), join(root, 'src', 'leak.ts'));
  const sent: ViewMessage[] = [];
  const opened: Source[] = [];
  const shown: [string, FileShow][] = [];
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
    showFile: (path: string, how: FileShow) => void shown.push([path, how]),
    watchFiles: () => ({ dispose: () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);

  return { base, sent, opened, shown, send: (m: HostMessage) => deliver(m) };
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

describe('files the agent made outside the project', () => {
  it('resolves an absolute file, serves only an image it resolved, and reveals the rest', async () => {
    const { base, sent, shown, send } = setup();
    const shot = join(base, 'out', 'shot.png');
    const log = join(base, 'out', 'run.log');

    await send({ kind: ToHost.FileRefs, paths: [shot, log, `${base}/out/../secret.ts`] });
    await send({ kind: ToHost.ArtifactGet, file: shot });
    await send({ kind: ToHost.ArtifactGet, file: join(base, 'secret.ts') });
    await send({ kind: ToHost.OpenFile, file: log });

    expect(sent.find((m) => m.kind === ToView.FileRefs)).toMatchObject({ resolved: { [shot]: shot, [log]: log, [`${base}/out/../secret.ts`]: null } });
    const served = sent.filter((m) => m.kind === ToView.ArtifactData);
    expect(served[0]).toMatchObject({ file: shot, artifact: { mimeType: 'image/png' } });
    expect(served[1]).toMatchObject({ artifact: null });
    expect(shown).toEqual([[log, FileShow.Reveal]]);
  });

  it('serves nothing the agent never referenced', async () => {
    const { base, sent, send } = setup();

    await send({ kind: ToHost.ArtifactGet, file: join(base, 'out', 'shot.png') });

    expect(sent.find((m) => m.kind === ToView.ArtifactData)).toMatchObject({ artifact: null });
  });
});
