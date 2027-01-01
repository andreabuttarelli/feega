import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { artifactFile, referencedFile } from './artifact-files';
import { placeFiles } from './ai/attachment-files';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);

describe('a file the page may ask for', () => {
  it('shows a picture saved outside the project', async () => {
    const root = mkdtempSync(join(tmpdir(), 'artifact-root-'));
    const outside = mkdtempSync(join(tmpdir(), 'artifact-outside-'));
    const shot = join(outside, 'shot.png');
    writeFileSync(shot, PNG);

    expect(await referencedFile(root, shot)).toBe(shot);
    expect(await artifactFile(root, shot)).toEqual({ mimeType: 'image/png', data: PNG.toString('base64') });
  });

  it('reads an attachment kept in the global folder', async () => {
    const root = mkdtempSync(join(tmpdir(), 'artifact-root-'));
    const home = mkdtempSync(join(tmpdir(), 'artifact-home-'));
    const [mention] = await placeFiles({ root, chat: 'c1', files: [{ name: 'shot.png', data: PNG.toString('base64') }], home });
    const at = mention!.slice(1);

    expect(await referencedFile(root, at)).toBe(at);
    expect(await artifactFile(root, at)).toEqual({ mimeType: 'image/png', data: PNG.toString('base64') });
  });
});
