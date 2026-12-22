import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../../messages';
import { AcpId } from '../ai/acp-agents';
import type { ImportedChat } from '../ai/ai-chat';
import { ItemKind } from '../ai/transcript';
import { importHost } from './import-host';
import { Origin } from './plan';
import { ImportSource, claudeDirOf } from './sources';

const PROJECT = '/work/site';

const line = (value: object): string => JSON.stringify(value);

const SESSION = [line({ type: 'user', sessionId: 'cc-1', cwd: PROJECT, timestamp: '2026-12-01T10:00:00Z', message: { role: 'user', content: 'Shrink the hero' } }), line({ type: 'assistant', sessionId: 'cc-1', timestamp: '2026-12-01T10:00:01Z', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } })].join('\n');

let home = '';

function setup(installed: AcpId[] = [AcpId.Claude, AcpId.Codex]) {
  const posts: ViewMessage[] = [];
  const started: ImportedChat[] = [];
  const host = importHost({ home: () => home, cwd: () => PROJECT, installed: () => installed, start: async (chat) => void started.push(chat), post: (message) => void posts.push(message) });
  const rows = () => posts.flatMap((message) => (message.kind === ToView.ImportSessions ? [message.rows] : [])).at(-1);
  const results = () => posts.flatMap((message) => (message.kind === ToView.ImportResult ? [message.error] : []));

  return { host, started, rows, results };
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'import-host-'));
  const dir = join(home, '.claude', 'projects', claudeDirOf(PROJECT));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'cc-1.jsonl'), SESSION);
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

describe('importHost', () => {
  it('posts the sessions of the open project when the list opens', async () => {
    const t = setup();

    await t.host.list();

    expect(t.rows()?.map((row) => [row.id, row.title, row.count, row.agent])).toEqual([['cc-1', 'Shrink the hero', 2, AcpId.Claude]]);
  });

  it('resumes a local session natively, with its history open', async () => {
    const t = setup();
    await t.host.list();

    await t.host.session({ source: ImportSource.ClaudeCode, id: 'cc-1', picked: null });

    expect(t.started).toHaveLength(1);
    expect(t.started[0]).toMatchObject({ agent: AcpId.Claude, session: 'cc-1', from: null, title: 'Shrink the hero' });
    expect(t.started[0].items.map((item) => item.kind)).toEqual([ItemKind.User, ItemKind.Agent]);
    expect(t.started[0].items.some((item) => 'imported' in item)).toBe(false);
    expect(t.results()).toEqual([null]);
  });

  it('summarises into another agent, with the original collapsed', async () => {
    const t = setup();
    await t.host.list();

    await t.host.session({ source: ImportSource.ClaudeCode, id: 'cc-1', picked: AcpId.Codex });

    expect(t.started[0]).toMatchObject({ agent: AcpId.Codex, session: null, from: 'Claude Code' });
    expect(t.started[0].items.every((item) => 'imported' in item)).toBe(true);
  });

  it('only opens sessions it listed, never a path from the view', async () => {
    const t = setup();

    await t.host.session({ source: ImportSource.ClaudeCode, id: '../../etc/passwd', picked: null });

    expect(t.started).toEqual([]);
    expect(t.results()[0]).toMatch(/not found/i);
  });

  it('summarises a pasted conversation into the chosen agent', async () => {
    const t = setup();

    await t.host.text({ text: 'You: Why is it slow?\nChatGPT: Images.', name: null, origin: Origin.Pasted, picked: AcpId.Codex });

    expect(t.started[0]).toMatchObject({ agent: AcpId.Codex, session: null });
    expect(t.started[0].from).toContain('pasted');
    expect(t.started[0].items.map((item) => item.kind)).toEqual([ItemKind.User, ItemKind.Agent]);
  });

  it('names the file in a file import', async () => {
    const t = setup();

    await t.host.text({ text: '## User\nHi\n\n## Assistant\nHello', name: 'export.md', origin: Origin.File, picked: null });

    expect(t.started[0].from).toContain('export.md');
    expect(t.started[0].agent).toBe(AcpId.Claude);
  });

  it('says so when the text holds no messages', async () => {
    const t = setup();

    await t.host.text({ text: '   ', name: null, origin: Origin.Pasted, picked: null });

    expect(t.started).toEqual([]);
    expect(t.results()[0]).toMatch(/no messages/i);
  });

  it('says so when no agent is installed', async () => {
    const t = setup([]);

    await t.host.text({ text: 'You: hi', name: null, origin: Origin.Pasted, picked: null });

    expect(t.started).toEqual([]);
    expect(t.results()[0]).toMatch(/no coding agent/i);
  });
});
