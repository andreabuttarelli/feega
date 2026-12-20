import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { placeFiles } from './attachment-files';

const base64 = (text: string) => Buffer.from(text).toString('base64');
const project = () => mkdtempSync(join(tmpdir(), 'attach-'));

describe('placing attachments for the agent', () => {
  it('saves a document under .feega/attachments/<chat> and mentions it', async () => {
    const root = project();

    const mentions = await placeFiles({ root, chat: 'c1', files: [{ name: 'brief.md', data: base64('# hello') }] });

    expect(mentions).toEqual(['@.feega/attachments/c1/brief.md']);
    expect(readFileSync(join(root, '.feega/attachments/c1/brief.md'), 'utf8')).toBe('# hello');
  });

  it('keeps the saved files out of git', async () => {
    const root = project();

    await placeFiles({ root, chat: 'c1', files: [{ name: 'a.pdf', data: base64('x') }] });

    expect(readFileSync(join(root, '.feega/attachments/.gitignore'), 'utf8')).toBe('*\n');
  });

  it('notes a binary or unknown type', async () => {
    const mentions = await placeFiles({ root: project(), chat: 'c1', files: [{ name: 'a.zip', data: base64('x') }] });

    expect(mentions).toEqual(['@.feega/attachments/c1/a.zip (binary or unknown type, it may not be readable)']);
  });

  it('keeps two files of the same name apart', async () => {
    const root = project();

    const mentions = await placeFiles({ root, chat: 'c1', files: [{ name: 'a.md', data: base64('1') }, { name: 'a.md', data: base64('2') }] });

    expect(mentions).toEqual(['@.feega/attachments/c1/a.md', '@.feega/attachments/c1/a-2.md']);
    expect(readFileSync(join(root, '.feega/attachments/c1/a-2.md'), 'utf8')).toBe('2');
  });

  it('never writes outside its folder, whatever the name says', async () => {
    const root = project();

    const mentions = await placeFiles({ root, chat: 'c1', files: [{ name: '../../evil.md', data: base64('x') }] });

    expect(mentions).toEqual(['@.feega/attachments/c1/evil.md']);
    expect(existsSync(join(root, 'evil.md'))).toBe(false);
  });

  it('sends a file inside the project as a relative path, without copying it', async () => {
    const root = project();
    mkdirSync(join(root, 'src'));

    const mentions = await placeFiles({ root, chat: 'c1', files: [{ name: 'a.ts', path: join(root, 'src/a.ts') }] });

    expect(mentions).toEqual(['@src/a.ts']);
    expect(existsSync(join(root, '.feega'))).toBe(false);
  });

  it('sends a file outside the project as an absolute path', async () => {
    const outside = project();

    const mentions = await placeFiles({ root: project(), chat: 'c1', files: [{ name: 'n.md', path: join(outside, 'n.md') }] });

    expect(mentions).toEqual([`@${join(outside, 'n.md')}`]);
  });

  it('sends a folder as its absolute path, without copying it', async () => {
    const root = project();
    const folder = join(root, 'assets');
    mkdirSync(folder);

    const mentions = await placeFiles({ root, chat: 'c1', files: [{ name: 'assets', path: folder }] });

    expect(mentions).toEqual([`@${folder} (folder, explore it with your tools)`]);
    expect(existsSync(join(root, '.feega'))).toBe(false);
  });
});
