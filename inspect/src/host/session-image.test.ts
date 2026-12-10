import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

type Chosen = { name: string; bytes: Uint8Array } | null;

function setup(chosen?: Chosen) {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const dir = mkdtempSync(join(tmpdir(), 'feega-session-img-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { react: '1' } }));
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    pickImage: chosen === undefined ? undefined : async () => chosen,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore()
  } as unknown as Platform;
  inspectSession(platform, dir);
  return { dir, sent, send: (m: HostMessage) => handle(m) };
}

const saved = (sent: ViewMessage[]) => sent.find((m) => m.kind === ToView.ImageSaved);

describe('an image chosen for a fill', () => {
  it('an uploaded file is copied into the public folder and its url comes back', async () => {
    const { dir, sent, send } = setup();

    await send({ kind: ToHost.ImageUpload, name: 'hero.jpg', data: Buffer.from([1, 2, 3]).toString('base64') });

    expect(saved(sent)).toEqual({ kind: ToView.ImageSaved, url: '/images/hero.jpg' });
    expect(existsSync(join(dir, 'public/images/hero.jpg'))).toBe(true);
  });

  it('the file picker of the host feeds the same copy', async () => {
    const { dir, sent, send } = setup({ name: 'bg.png', bytes: new Uint8Array([9]) });

    await send({ kind: ToHost.ImageChoose });

    expect(saved(sent)).toEqual({ kind: ToView.ImageSaved, url: '/images/bg.png' });
    expect(existsSync(join(dir, 'public/images/bg.png'))).toBe(true);
  });

  it('a cancelled picker says nothing', async () => {
    const { sent, send } = setup(null);

    await send({ kind: ToHost.ImageChoose });

    expect(saved(sent)).toBeUndefined();
  });

  it('a file that is not an image is reported, not copied', async () => {
    const { dir, sent, send } = setup();

    await send({ kind: ToHost.ImageUpload, name: 'x.js', data: '' });

    expect(saved(sent)).toBeUndefined();
    expect(sent.find((m) => m.kind === ToView.Edited)).toMatchObject({ ok: false });
    expect(existsSync(join(dir, 'public'))).toBe(false);
  });
});

describe('an image chosen for the agent chat', () => {
  const picked = (sent: ViewMessage[]) => sent.find((m) => m.kind === ToView.AiImagePicked);

  it('the host picker hands the bytes to the panel without saving them in the project', async () => {
    const { dir, sent, send } = setup({ name: 'shot.png', bytes: new Uint8Array([1, 2, 3]) });

    await send({ kind: ToHost.AiPickImage });

    expect(picked(sent)).toEqual({ kind: ToView.AiImagePicked, name: 'shot.png', data: Buffer.from([1, 2, 3]).toString('base64') });
    expect(existsSync(join(dir, 'public'))).toBe(false);
  });

  it('a cancelled picker says nothing', async () => {
    const { sent, send } = setup(null);

    await send({ kind: ToHost.AiPickImage });

    expect(picked(sent)).toBeUndefined();
  });
});

describe('an image replaced on an element', () => {
  const HERO = `import Image from 'next/image';\nimport hero from './hero.jpg';\n\nexport const A = () => <Image src={hero} alt="Hero" />;\n`;

  it('an imported image is written next to the original and the import follows', async () => {
    const { dir, sent, send } = setup();
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src/Hero.tsx'), HERO);
    writeFileSync(join(dir, 'src/hero.jpg'), 'old');

    await send({ kind: ToHost.ImageReplace, at: 'src/Hero.tsx:4:24', name: 'team.png', data: Buffer.from([1, 2, 3]).toString('base64') });

    expect(sent.find((m) => m.kind === ToView.Edited)).toMatchObject({ ok: true });
    expect([...readFileSync(join(dir, 'src/team.png'))]).toEqual([1, 2, 3]);
    expect(readFileSync(join(dir, 'src/Hero.tsx'), 'utf8')).toContain(`from './team.png'`);
  });

  it('the host picker feeds the same replacement', async () => {
    const { dir, send } = setup({ name: 'pick.png', bytes: new Uint8Array([7]) });
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src/Hero.tsx'), HERO);

    await send({ kind: ToHost.ImageReplace, at: 'src/Hero.tsx:4:24' });

    expect(readFileSync(join(dir, 'src/Hero.tsx'), 'utf8')).toContain(`from './pick.png'`);
  });
});
