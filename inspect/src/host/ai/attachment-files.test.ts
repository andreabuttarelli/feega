import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chatAttachmentsDir } from '../chat-folder';
import { shortMentions } from '../../attachments';
import { placeFiles, removeAttachments } from './attachment-files';

const root = () => mkdtempSync(join(tmpdir(), 'chat-files-root-'));
const home = () => mkdtempSync(join(tmpdir(), 'chat-files-home-'));
const pdf = Buffer.from('%PDF').toString('base64');

describe('files attached to a chat', () => {
  it('stores them in the Feega global folder for the project, never in the project', async () => {
    const project = root();
    const dir = home();

    const mentions = await placeFiles({ root: project, chat: 'c1', files: [{ name: '../brief.pdf', data: pdf }], home: dir });

    const at = join(chatAttachmentsDir(project, 'c1', dir), 'brief.pdf');
    expect(mentions).toEqual([`@${at}`]);
    expect(readFileSync(at, 'utf8')).toBe('%PDF');
    expect(existsSync(join(project, '.feega'))).toBe(false);
  });

  it('keeps two projects with the same chat id apart', async () => {
    const one = root();
    const two = root();
    const dir = home();

    await placeFiles({ root: one, chat: 'c1', files: [{ name: 'a.txt', data: pdf }], home: dir });
    await placeFiles({ root: two, chat: 'c1', files: [{ name: 'a.txt', data: pdf }], home: dir });

    expect(chatAttachmentsDir(one, 'c1', dir)).not.toBe(chatAttachmentsDir(two, 'c1', dir));
  });

  it('names a second file with the same name differently', async () => {
    const project = root();
    const dir = home();

    const mentions = await placeFiles({ root: project, chat: 'c1', files: [{ name: 'a.txt', data: pdf }, { name: 'a.txt', data: pdf }], home: dir });

    expect(mentions.map((mention) => mention.split('/').pop())).toEqual(['a.txt', 'a-2.txt']);
  });

  it('references a file in the project without copying it, and a folder by absolute path', async () => {
    const project = root();
    const folder = root();
    writeFileSync(join(project, 'a.txt'), 'a');

    const mentions = await placeFiles({ root: project, chat: 'c1', files: [{ name: 'a.txt', path: join(project, 'a.txt') }, { name: 'assets', path: folder }], home: home() });

    expect(mentions).toEqual(['@a.txt', `@${folder} (folder, explore it with your tools)`]);
    expect(existsSync(join(project, '.feega'))).toBe(false);
  });

  it('removes only the chat it stored in the global folder, leaving old project files and other chats', async () => {
    const project = root();
    const dir = home();
    await placeFiles({ root: project, chat: 'c1', files: [{ name: 'one.txt', data: pdf }], home: dir });
    await placeFiles({ root: project, chat: 'c2', files: [{ name: 'two.txt', data: pdf }], home: dir });
    mkdirSync(join(project, '.feega/attachments/c1'), { recursive: true });
    writeFileSync(join(project, '.feega/attachments/c1/old.txt'), 'old');

    await removeAttachments(project, 'c1', dir);

    expect(existsSync(chatAttachmentsDir(project, 'c1', dir))).toBe(false);
    expect(existsSync(join(chatAttachmentsDir(project, 'c2', dir), 'two.txt'))).toBe(true);
    expect(readFileSync(join(project, '.feega/attachments/c1/old.txt'), 'utf8')).toBe('old');
  });

  it('does not delete anything for a chat id that leaves its folder', async () => {
    const project = root();
    const dir = home();
    await placeFiles({ root: project, chat: 'c1', files: [{ name: 'one.txt', data: pdf }], home: dir });

    await removeAttachments(project, '..', dir);

    expect(existsSync(join(chatAttachmentsDir(project, 'c1', dir), 'one.txt'))).toBe(true);
  });

  it('shows a stored file by its name in the sent message', async () => {
    const root = mkdtempSync(join(tmpdir(), 'mention-root-'));
    const home = mkdtempSync(join(tmpdir(), 'mention home-'));
    const files = ['one two.pdf', 'b.md'].map((name) => ({ name, data: '' }));
    const text = [...(await placeFiles({ root, chat: 'c-1', files, home })), 'see @/other/c.md'].join('\n\n');

    expect(shortMentions(text)).toBe('@one two.pdf\n\n@b.md\n\nsee @/other/c.md');
  });
});
