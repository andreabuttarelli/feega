import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { Access, protectedPath } from '../../../../packages/share-protocol/src/file-path';

const SHARED_ERROR = 'Other projects are closed while this one is shared.';
const NO_PROJECTS = 'There are no other projects here.';
const MAX_LIST_FILES = 400;
const MAX_TEXT_CHARS = 60_000;
const MAX_SEARCH_LINES = 60;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.svelte-kit']);
const EXTRA_SECRET = /(^|\/)(credentials[^/]*|secrets[^/]*|\.feega\/chats(\/|$))/i;
const WINDOWS_DRIVE = /^[a-zA-Z]:/;
const SEPARATOR = '/';

export type OtherProjectsDeps = {
  recents: () => string[];
  current: (chat?: string) => string[];
  permit: (chat: string, title: string) => Promise<boolean>;
  shared: () => boolean;
  selected?: () => string[];
};

export type ProjectEntry = { name: string };

export type ListResult = { projects: ProjectEntry[] } | { error: string };

export type EnterResult = { root: string; name: string } | { error: string };

export type LookOptions = { path?: string; search?: string };

export type LookResult =
  | { project: string; files: string[]; cut?: true; note?: string }
  | { project: string; path: string; text: string; cut?: true; note?: string }
  | { project: string; matches: string[]; cut?: true; note?: string }
  | { error: string };

type Resolved = { name: string; real: string };

const realOf = (path: string): string | null => {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
};

const isDir = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

const isFile = (path: string): boolean => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

const posixOf = (path: string): string => path.replace(/\\/g, SEPARATOR);

const isSecret = (rel: string): boolean => {
  const clean = posixOf(rel);

  return protectedPath(clean, Access.Read) || EXTRA_SECRET.test(clean);
};

const staysInside = (root: string, target: string): boolean => {
  const rel = relative(root, target);

  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
};

const isBinary = (data: Buffer): boolean => data.includes(0);

const projectName = (real: string, counts: Map<string, number>): string => {
  const base = basename(real);
  if ((counts.get(base.toLowerCase()) ?? 0) > 1) {
    return `${basename(dirname(real))}/${base}`;
  }

  return base;
};

const walkFiles = (root: string, limit: number): { files: string[]; cut: boolean } => {
  const files: string[] = [];
  let cut = false;

  const visit = (dir: string): void => {
    if (cut) {
      return;
    }

    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (cut) {
        return;
      }

      const full = join(dir, entry.name);
      const rel = posixOf(relative(root, full));

      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) {
          continue;
        }
        visit(full);
        continue;
      }

      if (isSecret(rel)) {
        continue;
      }

      const real = realOf(full);
      if (!real || !staysInside(root, real) || !isFile(real)) {
        continue;
      }

      const realRel = posixOf(relative(root, real));
      if (isSecret(realRel)) {
        continue;
      }

      if (files.length >= limit) {
        cut = true;
        return;
      }

      files.push(rel);
    }
  };

  visit(root);

  return { files, cut };
};

const readTextFile = (root: string, rawPath: string): { path: string; text: string; cut: boolean } | { error: string } => {
  if (rawPath.includes('\0') || isAbsolute(rawPath) || rawPath.startsWith(SEPARATOR) || WINDOWS_DRIVE.test(rawPath)) {
    return { error: 'Path must be relative to the project root.' };
  }

  const candidate = join(root, rawPath);
  const real = realOf(candidate);
  if (!real || !staysInside(root, real)) {
    return { error: 'Path is outside the project or does not exist.' };
  }

  if (!isFile(real)) {
    return { error: 'Path is not a readable file.' };
  }

  const rel = posixOf(relative(root, real));
  if (isSecret(rawPath) || isSecret(rel)) {
    return { error: `Refused to read secret file: ${rel}.` };
  }

  const raw = readFileSync(real);
  if (isBinary(raw)) {
    return { error: `Refused to read binary file: ${rel}.` };
  }

  const decoded = raw.toString('utf8');
  if (decoded.length > MAX_TEXT_CHARS) {
    return { path: rel, text: decoded.slice(0, MAX_TEXT_CHARS), cut: true };
  }

  return { path: rel, text: decoded, cut: false };
};

const searchFiles = (root: string, query: string): { matches: string[]; cut: boolean } => {
  const needle = query.toLowerCase();
  const { files } = walkFiles(root, Number.MAX_SAFE_INTEGER);
  const matches: string[] = [];

  for (const rel of files) {
    const full = join(root, rel);
    let raw: Buffer;
    try {
      raw = readFileSync(full);
    } catch {
      continue;
    }

    if (isBinary(raw)) {
      continue;
    }

    const lines = raw.toString('utf8').split(/\r?\n/);
    for (let index = 0; index < lines.length; index++) {
      if (!lines[index]!.toLowerCase().includes(needle)) {
        continue;
      }

      if (matches.length >= MAX_SEARCH_LINES) {
        return { matches, cut: true };
      }

      matches.push(`${rel}:${index + 1}: ${lines[index]}`);
    }
  }

  return { matches, cut: false };
};

export function otherProjects({ recents, current, permit, shared, selected }: OtherProjectsDeps) {
  const allowed = new Set<string>();
  const asking = new Map<string, Promise<EnterResult>>();

  const available = (chat?: string): Resolved[] => {
    const open = new Set(current(chat).flatMap((dir) => realOf(dir) ?? []));
    const picked = selected?.() ?? [];
    const chosen = picked.length > 0 ? new Set(picked.flatMap((dir) => realOf(dir) ?? [dir])) : null;
    const seen = new Set<string>();
    const reals: string[] = [];

    for (const dir of recents()) {
      const real = realOf(dir);
      if (!real || open.has(real) || seen.has(real) || !isDir(real) || (chosen && !chosen.has(real))) {
        continue;
      }
      seen.add(real);
      reals.push(real);
    }

    const counts = new Map<string, number>();
    for (const real of reals) {
      const key = basename(real).toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return reals.map((real) => ({ name: projectName(real, counts), real }));
  };

  const list = (chat?: string): ListResult => {
    if (shared()) {
      return { error: SHARED_ERROR };
    }

    return { projects: available(chat).map(({ name }) => ({ name })) };
  };

  const askPermit = (chat: string, project: Resolved, key: string): Promise<EnterResult> => {
    const pending = asking.get(key);
    if (pending) {
      return pending;
    }

    const work = permit(chat, `Look in ${project.name}?`)
      .then((yes): EnterResult => {
        if (shared()) {
          return { error: SHARED_ERROR };
        }
        if (!yes) {
          return { error: `The person did not allow looking in ${project.name}. Do not ask again this turn.` };
        }
        allowed.add(key);

        return { root: project.real, name: project.name };
      })
      .finally(() => {
        asking.delete(key);
      });

    asking.set(key, work);

    return work;
  };

  const enter = async (chat: string, wanted: string): Promise<EnterResult> => {
    if (shared()) {
      return { error: SHARED_ERROR };
    }

    const projects = available(chat);
    if (projects.length === 0) {
      return { error: NO_PROJECTS };
    }

    const needle = wanted.trim().toLowerCase();
    const project = projects.find((entry) => entry.name.toLowerCase() === needle);
    if (!project) {
      return { error: `No other project named "${wanted}".` };
    }

    const key = `${chat}\0${project.real}`;
    if (allowed.has(key)) {
      return { root: project.real, name: project.name };
    }

    return askPermit(chat, project, key);
  };

  const look = async (chat: string, wanted: string, options: LookOptions = {}): Promise<LookResult> => {
    const entered = await enter(chat, wanted);
    if ('error' in entered) {
      return entered;
    }

    if (shared()) {
      return { error: SHARED_ERROR };
    }

    if (options.search) {
      const { matches, cut } = searchFiles(entered.root, options.search);

      return cut
        ? { project: entered.name, matches, cut: true, note: `Showing the first ${MAX_SEARCH_LINES} matches.` }
        : { project: entered.name, matches };
    }

    if (options.path) {
      const read = readTextFile(entered.root, options.path);
      if ('error' in read) {
        return read;
      }

      return read.cut
        ? { project: entered.name, path: read.path, text: read.text, cut: true, note: `Showing the first ${MAX_TEXT_CHARS} characters.` }
        : { project: entered.name, path: read.path, text: read.text };
    }

    const { files, cut } = walkFiles(entered.root, MAX_LIST_FILES);

    return cut
      ? { project: entered.name, files, cut: true, note: `Showing the first ${MAX_LIST_FILES} files.` }
      : { project: entered.name, files };
  };

  return { list, enter, look };
}

export type OtherProjects = ReturnType<typeof otherProjects>;
