import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARTIFACT_LIMITS, artifactFile, referencedFile } from './artifact-files';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const MP4 = Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);

function setup() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'feega-artifacts-')));
  const root = join(base, 'app');
  mkdirSync(join(root, '.feega'), { recursive: true });
  mkdirSync(join(base, 'out'));
  writeFileSync(join(root, '.feega', 'a.png'), PNG);
  writeFileSync(join(base, 'out', 'shot.png'), PNG);
  writeFileSync(join(base, 'out', 'fake.png'), 'not an image at all');
  writeFileSync(join(base, 'out', 'clip.mp4'), MP4);
  writeFileSync(join(base, 'out', 'page.html'), '<h1>hi</h1>');
  writeFileSync(join(base, 'out', 'notes.md'), '# Notes');
  writeFileSync(join(base, 'out', 'logo.svg'), '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>');
  writeFileSync(join(base, 'out', 'binary.html'), Buffer.from([0x3c, 0, 1, 2]));
  writeFileSync(join(base, 'out', 'run.log'), 'ok');
  writeFileSync(join(base, 'secret.txt'), 'password');
  symlinkSync(join(base, 'secret.txt'), join(base, 'out', 'link.png'));

  return { base, root };
}

describe('serving a file the agent referenced', () => {
  it('serves a project image by its relative path', async () => {
    const { root } = setup();

    expect(await artifactFile(root, '.feega/a.png')).toEqual({ mimeType: 'image/png', data: PNG.toString('base64') });
  });

  it('serves an absolute image outside the project', async () => {
    const { root, base } = setup();

    expect(await artifactFile(root, join(base, 'out', 'shot.png'))).toMatchObject({ mimeType: 'image/png' });
  });

  it('serves svg, video, html and markdown with their types', async () => {
    const { root, base } = setup();
    const type = async (name: string) => (await artifactFile(root, join(base, 'out', name)))?.mimeType;

    expect(await type('logo.svg')).toBe('image/svg+xml');
    expect(await type('clip.mp4')).toBe('video/mp4');
    expect(await type('page.html')).toBe('text/html');
    expect(await type('notes.md')).toBe('text/markdown');
  });

  it('refuses a file whose bytes are not its type', async () => {
    const { root, base } = setup();

    expect(await artifactFile(root, join(base, 'out', 'fake.png'))).toBeNull();
    expect(await artifactFile(root, join(base, 'out', 'binary.html'))).toBeNull();
  });

  it('refuses kinds that are never served', async () => {
    const { root, base } = setup();

    expect(await artifactFile(root, join(base, 'out', 'run.log'))).toBeNull();
    expect(await artifactFile(root, join(base, 'secret.txt'))).toBeNull();
    expect(await artifactFile(root, '/etc/hosts')).toBeNull();
  });

  it('refuses parent segments, a missing file and a directory', async () => {
    const { root, base } = setup();

    expect(await artifactFile(root, '../out/shot.png')).toBeNull();
    expect(await artifactFile(root, `${base}/out/../out/shot.png`)).toBeNull();
    expect(await artifactFile(root, join(base, 'out', 'none.png'))).toBeNull();
    expect(await artifactFile(root, join(base, 'out'))).toBeNull();
  });

  it('refuses a symlink that points at something that is not an image', async () => {
    const { root, base } = setup();

    expect(await artifactFile(root, join(base, 'out', 'link.png'))).toBeNull();
  });

  it('refuses a file over its size limit', async () => {
    const { root, base } = setup();
    writeFileSync(join(base, 'out', 'big.png'), Buffer.concat([PNG, Buffer.alloc(ARTIFACT_LIMITS.image)]));

    expect(await artifactFile(root, join(base, 'out', 'big.png'))).toBeNull();
  });
});

describe('resolving a referenced path', () => {
  it('keeps a project file relative', async () => {
    const { root } = setup();

    expect(await referencedFile(root, '.feega/a.png')).toBe('.feega/a.png');
  });

  it('accepts an absolute file outside the project, of any kind', async () => {
    const { root, base } = setup();

    expect(await referencedFile(root, join(base, 'out', 'run.log'))).toBe(join(base, 'out', 'run.log'));
  });

  it('refuses a relative path outside the project, a parent path and a missing file', async () => {
    const { root, base } = setup();

    expect(await referencedFile(root, '../secret.txt')).toBeNull();
    expect(await referencedFile(root, `${base}/out/../secret.txt`)).toBeNull();
    expect(await referencedFile(root, join(base, 'out', 'none.png'))).toBeNull();
  });
});
