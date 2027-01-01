import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { artifactFile, referencedFile } from './artifact-files';
import { placeFiles } from './ai/attachment-files';
import { artifactsDir } from './chat-folder';
import { previewDirOf } from './preview-store';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);

const dirs = () => {
  const home = mkdtempSync(join(tmpdir(), 'chat-access-home-'));
  const root = mkdtempSync(join(tmpdir(), 'chat-access-root-'));
  const other = mkdtempSync(join(tmpdir(), 'chat-access-other-'));
  const outside = mkdtempSync(join(tmpdir(), 'chat-access-outside-'));
  writeFileSync(join(outside, 'secret.png'), PNG);

  return { home, root, other, outside };
};

describe('a file the page may ask for', () => {
  it('resolves project files, chat attachments, agent artifacts and previews of this project', async () => {
    const { home, root, other } = dirs();
    writeFileSync(join(root, 'note.md'), '# hi');
    const [mention] = await placeFiles({ root, chat: 'c1', files: [{ name: 'brief.pdf', data: Buffer.from('%PDF').toString('base64') }], home });
    const attached = mention!.slice(1);
    mkdirSync(artifactsDir(root, home), { recursive: true });
    const made = join(artifactsDir(root, home), 'shot.png');
    writeFileSync(made, PNG);
    mkdirSync(previewDirOf(home, root), { recursive: true });
    const preview = join(previewDirOf(home, root), 'board--posters----1.png');
    writeFileSync(preview, PNG);
    const [otherMention] = await placeFiles({ root: other, chat: 'c1', files: [{ name: 'other.pdf', data: Buffer.from('%PDF').toString('base64') }], home });

    expect(await referencedFile(root, 'note.md', { home })).toBe('note.md');
    expect(await referencedFile(root, join(root, 'note.md'), { home })).toBe('note.md');
    expect(await referencedFile(root, attached, { home })).toBe(attached);
    expect(await referencedFile(root, made, { home })).toBe(made);
    expect(await referencedFile(root, preview, { home })).toBe(preview);
    expect(await referencedFile(root, otherMention!.slice(1), { home })).toBeNull();
  });

  it('refuses any path on the disk that does not belong to the project chats', async () => {
    const { home, root, outside } = dirs();
    const loose = join(outside, 'secret.png');
    writeFileSync(join(root, 'a.ts'), 'x');

    expect(await referencedFile(root, loose, { home })).toBeNull();
    expect(await referencedFile(root, '/etc/hosts', { home })).toBeNull();
    expect(await artifactFile(root, loose, { home })).toBeNull();
  });

  it('refuses a symlink inside the chat folder that leaves it', async () => {
    const { home, root, outside } = dirs();
    const [mention] = await placeFiles({ root, chat: 'c1', files: [{ name: 'brief.pdf', data: Buffer.from('%PDF').toString('base64') }], home });
    const attached = mention!.slice(1);
    const leak = join(attached, '..', 'leak.png');
    symlinkSync(join(outside, 'secret.png'), leak);

    expect(await referencedFile(root, leak, { home })).toBeNull();
  });

  it('reads the image bytes of a chat attachment', async () => {
    const { home, root } = dirs();
    const [mention] = await placeFiles({ root, chat: 'c1', files: [{ name: 'shot.png', data: PNG.toString('base64') }], home });

    expect(await artifactFile(root, mention!.slice(1), { home })).toEqual({ mimeType: 'image/png', data: PNG.toString('base64') });
  });
});
