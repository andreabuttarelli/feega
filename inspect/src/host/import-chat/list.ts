import { readFile, stat } from 'node:fs/promises';
import type { AcpId } from '../ai/acp-agents';
import { SOURCES, ImportSource, sameDir, type Candidate } from './sources';
import { countOf, type Parsed } from './turns';

export type SessionRow = { source: ImportSource; id: string; title: string; at: number; count: number; agent: AcpId; resumable: boolean };

export type Found = { row: SessionRow; file: string };

const PER_SOURCE = 30;
const READ_MAX_BYTES = 25 * 1024 * 1024;

const sources = Object.keys(SOURCES) as ImportSource[];

async function read(file: string): Promise<string | null> {
  const info = await stat(file).catch(() => null);

  return info && info.size <= READ_MAX_BYTES ? readFile(file, 'utf8').catch(() => null) : null;
}

async function foundOf(source: ImportSource, cwd: string, one: Candidate): Promise<(Found & { mtime: number }) | null> {
  const def = SOURCES[source];
  const text = await read(one.file);
  if (text === null) {
    return null;
  }
  const parsed = def.parse(text);
  if (!parsed.id || !countOf(parsed) || (parsed.cwd !== null && !sameDir(parsed.cwd, cwd))) {
    return null;
  }

  return { file: one.file, mtime: one.at, row: { source, id: parsed.id, title: parsed.title || def.label, at: parsed.at || one.at, count: countOf(parsed), agent: def.agent, resumable: def.resumable } };
}

export async function listSessions({ home, cwd }: { home: string; cwd: string }): Promise<Found[]> {
  const perSource = await Promise.all(
    sources.map(async (source) => {
      const candidates = await SOURCES[source].locate(home, cwd, PER_SOURCE);

      return (await Promise.all(candidates.map((one) => foundOf(source, cwd, one)))).flatMap((one) => one ?? []);
    })
  );

  return perSource
    .flat()
    .sort((a, b) => b.mtime - a.mtime)
    .map(({ row, file }) => ({ row, file }));
}

export async function loadSession(found: Found): Promise<Parsed> {
  const text = await read(found.file);

  return SOURCES[found.row.source].parse(text ?? '');
}
