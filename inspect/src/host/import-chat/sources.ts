import { open, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { AcpId } from '../ai/acp-agents';
import { parseClaudeCode } from './claude-code';
import { cwdOfHead, parseCodex } from './codex';
import type { Parsed } from './turns';

export enum ImportSource {
  ClaudeCode = 'claude-code',
  Codex = 'codex'
}

export type Candidate = { file: string; at: number };

export type SourceDef = { label: string; agent: AcpId; resumable: boolean; locate: (home: string, cwd: string, limit: number) => Promise<Candidate[]>; parse: (text: string) => Parsed };

const HEAD_BYTES = 256 * 1024;
const CODEX_SCAN_MAX = 400;
const JSONL = '.jsonl';
const CODEX_FILE = /^rollout-.*\.jsonl$/;

export const sameDir = (a: string, b: string): boolean => a.replace(/\/+$/, '') === b.replace(/\/+$/, '');

export const claudeDirOf = (cwd: string): string => cwd.replace(/[^a-zA-Z0-9]/g, '-');

const listed = (dir: string): Promise<string[]> => readdir(dir).catch(() => []);

async function stamped(files: string[]): Promise<Candidate[]> {
  const found = await Promise.all(files.map((file) => stat(file).then((info) => ({ file, at: info.mtimeMs }), () => null)));

  return found.flatMap((one) => one ?? []).sort((a, b) => b.at - a.at);
}

async function claudeFiles(home: string, cwd: string, limit: number): Promise<Candidate[]> {
  const dir = join(home, '.claude', 'projects', claudeDirOf(cwd));
  const names = (await listed(dir)).filter((name) => name.endsWith(JSONL));

  return (await stamped(names.map((name) => join(dir, name)))).slice(0, limit);
}

async function headOf(file: string): Promise<string> {
  const handle = await open(file, 'r').catch(() => null);
  if (!handle) {
    return '';
  }
  try {
    const buffer = Buffer.alloc(HEAD_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEAD_BYTES, 0);

    return buffer.toString('utf8', 0, bytesRead).split('\n')[0];
  } finally {
    await handle.close();
  }
}

const descending = (names: string[]): string[] => [...names].sort().reverse();

async function codexRollouts(root: string): Promise<string[]> {
  const files: string[] = [];
  for (const year of descending(await listed(root))) {
    for (const month of descending(await listed(join(root, year)))) {
      for (const day of descending(await listed(join(root, year, month)))) {
        const names = descending(await listed(join(root, year, month, day))).filter((name) => CODEX_FILE.test(name));
        files.push(...names.map((name) => join(root, year, month, day, name)));
      }
    }
    if (files.length >= CODEX_SCAN_MAX) {
      break;
    }
  }

  return files.slice(0, CODEX_SCAN_MAX);
}

async function codexFiles(home: string, cwd: string, limit: number): Promise<Candidate[]> {
  const mine: string[] = [];
  for (const file of await codexRollouts(join(home, '.codex', 'sessions'))) {
    const there = cwdOfHead(await headOf(file));
    there !== null && sameDir(there, cwd) && mine.push(file);
    if (mine.length >= limit) {
      break;
    }
  }

  return stamped(mine);
}

export const SOURCES: Record<ImportSource, SourceDef> = {
  [ImportSource.ClaudeCode]: { label: 'Claude Code', agent: AcpId.Claude, resumable: true, locate: claudeFiles, parse: parseClaudeCode },
  [ImportSource.Codex]: { label: 'Codex', agent: AcpId.Codex, resumable: true, locate: codexFiles, parse: parseCodex }
};
