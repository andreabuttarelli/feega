import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ToolStatus, type ToolView } from '../ai/agent-session';
import { openAcpAgent } from '../ai/acp-session';
import { SignalKind } from '../signals/signal';
import { allowed, promptOf, runAgent } from './wake-agent';

const FAKE = fileURLToPath(new URL('../ai/fake-acp-agent.mjs', import.meta.url));

const tool = (kind: string, title: string): ToolView => ({ id: '1', title, kind, status: ToolStatus.Pending, diffs: [] });

const job = { request: { agent: 'developer', signal: { kind: SignalKind.NewCommits, project: 'app', route: '/pricing', fingerprint: 'abc' } }, variant: 'dev-fix' };

describe('what a wakeup agent may do', () => {
  it.each([
    ['read', 'Read src/app.css', true],
    ['search', 'Grep hero', true],
    ['other', 'feega_variant_write', true],
    ['other', 'mcp__feega__feega_variant_create', true],
    ['other', 'feega_look', true],
    ['edit', 'Write src/app.css', false],
    ['execute', 'git commit -m fix', false],
    ['other', 'feega_git', false],
    ['other', 'feega_variant_apply', false],
    ['fetch', 'GET https://example.com', false]
  ])('%s %s -> %s', (kind, title, expected) => {
    expect(allowed(tool(kind, title))).toBe(expected);
  });
});

describe('the wakeup prompt', () => {
  it('names the variant, the page and the signal, and forbids touching the project', () => {
    const text = promptOf('Keep the diff small.', job);

    expect(text).toContain('Keep the diff small.');
    expect(text).toContain('dev-fix');
    expect(text).toContain('/pricing');
    expect(text).toContain(SignalKind.NewCommits);
    expect(text).toMatch(/do not edit project files/i);
  });

  it('carries the memory of the agent right after its instructions', () => {
    const text = promptOf('Keep the diff small.', job, 'MEMORY BLOCK');

    expect(text.indexOf('MEMORY BLOCK')).toBeGreaterThan(text.indexOf('Keep the diff small.'));
    expect(text.indexOf('MEMORY BLOCK')).toBeLessThan(text.indexOf('Feega woke you'));
  });
});

describe('running the agent', () => {
  const launch = { command: process.execPath, args: [FAKE] };

  it('returns what the agent replied', async () => {
    const root = mkdtempSync(join(tmpdir(), 'wake-agent-'));

    const reply = await runAgent({ open: openAcpAgent, launch, mcp: [], root, timeoutMs: 5000, tokenCap: 1_000_000 }, 'echo');

    expect(reply).toContain('echo');
  });

  it('denies a direct file write by the agent', async () => {
    const root = mkdtempSync(join(tmpdir(), 'wake-agent-'));

    const reply = await runAgent({ open: openAcpAgent, launch, mcp: [], root, timeoutMs: 5000, tokenCap: 1_000_000 }, 'write notes.txt');

    expect(reply).toContain('denied');
  });

  it('gives up after the time limit', async () => {
    const root = mkdtempSync(join(tmpdir(), 'wake-agent-'));

    await expect(runAgent({ open: openAcpAgent, launch, mcp: [], root, timeoutMs: 100, tokenCap: 1_000_000 }, 'park')).rejects.toThrow(/time/i);
  });

  it('stops a run that used more than its token cap', async () => {
    const root = mkdtempSync(join(tmpdir(), 'wake-agent-'));

    await expect(runAgent({ open: openAcpAgent, launch, mcp: [], root, timeoutMs: 5000, tokenCap: 1000 }, 'usage')).rejects.toThrow(/token/i);
  });

  it('reports its tokens to the ledger and stops when the ledger says the day is spent', async () => {
    const root = mkdtempSync(join(tmpdir(), 'wake-agent-'));
    const counted: number[] = [];
    const spent = (tokens: number) => (counted.push(tokens), 'Daily cap reached: the project used 53000 of 50000 tokens today.');

    await expect(runAgent({ open: openAcpAgent, launch, mcp: [], root, timeoutMs: 5000, tokenCap: 1_000_000, spent }, 'usage')).rejects.toThrow(/Daily cap reached/);
    expect(counted).toEqual([53000]);
  });

  it('lets a run under its token cap finish', async () => {
    const root = mkdtempSync(join(tmpdir(), 'wake-agent-'));

    await expect(runAgent({ open: openAcpAgent, launch, mcp: [], root, timeoutMs: 5000, tokenCap: 100_000 }, 'usage')).resolves.toBe('');
  });
});
